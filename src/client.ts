import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  PatronusConfig,
  SearchParams,
  SearchResponse,
  RagParams,
  RagResponse,
  Project,
  Document,
  UploadDocumentParams,
  UploadDocumentResponse,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
  McpToolResult,
  StreamChunk,
} from './types';
import {
  PatronusError,
  AuthenticationError,
  PermissionError,
  NotFoundError,
  RateLimitError,
  McpError,
  NetworkError,
  MaxRetriesExceededError,
} from './errors';
import { streamRag } from './stream';

/** Internal config with all optional fields resolved to defaults */
type ResolvedConfig = Required<PatronusConfig>;

/**
 * Main entry point for the Patronus SDK.
 *
 * @example
 * ```typescript
 * import { PatronusMcpClient } from '@patronus/mcp-client';
 *
 * const client = new PatronusMcpClient({
 *   serverUrl: 'http://localhost:3000',
 *   pat: 'patronus_pat_xxxx',
 * });
 *
 * const projects = await client.listProjects();
 * const answer = await client.rag({ query: 'What is Patronus?', projectIds: [projects[0].id] });
 * console.log(answer.answer);
 * ```
 */
export class PatronusMcpClient {
  private readonly http: AxiosInstance;
  private readonly config: ResolvedConfig;

  constructor(config: PatronusConfig) {
    this.config = {
      timeout: 60_000,
      maxRetries: 3,
      retryDelay: 1_000,
      ...config,
    };

    this.http = axios.create({
      baseURL: this.config.serverUrl,
      timeout: this.config.timeout,
      headers: {
        Authorization: `Bearer ${this.config.pat}`,
        'Content-Type': 'application/json',
        'User-Agent': '@patronus/mcp-client/1.0.0',
      },
    });

    this.http.interceptors.response.use(
      (r) => r,
      (err: AxiosError) => { throw this.mapAxiosError(err); },
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────

  /** Map an AxiosError into the appropriate Patronus SDK error */
  private mapAxiosError(error: AxiosError): never {
    const status = error.response?.status;
    const data = error.response?.data as Record<string, unknown> | undefined;
    const msg = (data?.message as string) ?? error.message;

    if (!error.response) {
      throw new NetworkError(`Network error: ${error.message}`, error);
    }
    if (status === 401) throw new AuthenticationError(msg);
    if (status === 403) throw new PermissionError(msg);
    if (status === 404) throw new NotFoundError('Resource', msg);
    if (status === 429) throw new RateLimitError(msg);
    throw new PatronusError(msg, 'API_ERROR', status, error);
  }

  /** Determines whether an error should trigger a retry */
  private isRetryable(err: unknown): boolean {
    if (err instanceof AuthenticationError) return false;
    if (err instanceof PermissionError) return false;
    if (err instanceof McpError) return false;
    return true;
  }

  /** Exponential back-off sleep */
  private delay(attempt: number): Promise<void> {
    const ms = this.config.retryDelay * Math.pow(2, attempt);
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Call an MCP tool via JSON-RPC POST /mcp.
   * Retries on transient errors up to maxRetries times.
   */
  private async callTool(
    toolName: string,
    args: Record<string, unknown>,
    attempt = 0,
  ): Promise<McpToolResult> {
    const request: McpJsonRpcRequest = {
      jsonrpc: '2.0',
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    };

    try {
      const { data } = await this.http.post<McpJsonRpcResponse>('/mcp', request);

      if (data.error) {
        throw new McpError(data.error.message, data.error.code);
      }

      return (data.result as McpToolResult) ?? {};
    } catch (err) {
      if (this.isRetryable(err) && attempt < this.config.maxRetries) {
        await this.delay(attempt);
        return this.callTool(toolName, args, attempt + 1);
      }
      if (attempt >= this.config.maxRetries && !(err instanceof PatronusError)) {
        throw new MaxRetriesExceededError(attempt, err);
      }
      throw err;
    }
  }

  /** Extract and parse the first text content from a tool result */
  private extractText(result: McpToolResult): string | null {
    return result?.content?.[0]?.text ?? null;
  }

  /** Try JSON.parse; return the raw string on failure */
  private tryParse<T>(text: string): T | string {
    try {
      return JSON.parse(text) as T;
    } catch {
      return text;
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────────────

  /**
   * Semantic search across one or more projects.
   *
   * @example
   * ```typescript
   * const results = await client.search({
   *   query: 'how to authenticate',
   *   projectIds: ['proj_abc'],
   *   topK: 10,
   * });
   * ```
   */
  async search(params: SearchParams): Promise<SearchResponse> {
    const result = await this.callTool('search', {
      query: params.query,
      projectIds: params.projectIds,
      topK: params.topK ?? 10,
      scoreThreshold: params.scoreThreshold ?? 0,
    });

    const text = this.extractText(result);
    if (!text) {
      return { query: params.query, results: [], total: 0, processingTimeMs: 0 };
    }

    const parsed = this.tryParse<SearchResponse>(text);

    if (typeof parsed === 'string') {
      return { query: params.query, results: [], total: 0, processingTimeMs: 0 };
    }

    // Handle array result (legacy format)
    if (Array.isArray(parsed)) {
      return {
        query: params.query,
        results: parsed,
        total: parsed.length,
        processingTimeMs: 0,
      };
    }

    return parsed;
  }

  /**
   * RAG query – retrieves relevant context and generates an AI answer.
   * For streaming, use {@link ragStream} instead.
   *
   * @example
   * ```typescript
   * const { answer, citations } = await client.rag({
   *   query: 'What is the refund policy?',
   *   projectIds: ['proj_abc'],
   * });
   * ```
   */
  async rag(params: Omit<RagParams, 'stream'>): Promise<RagResponse> {
    const result = await this.callTool('rag', {
      query: params.query,
      projectIds: params.projectIds,
      topK: params.topK ?? 5,
      temperature: params.temperature ?? 0.7,
      ...(params.model ? { model: params.model } : {}),
    });

    const text = this.extractText(result);
    if (!text) {
      throw new McpError('RAG tool returned no content');
    }

    const parsed = this.tryParse<RagResponse>(text);
    if (typeof parsed !== 'string' && parsed.answer !== undefined) {
      return parsed;
    }

    // Plain-text fallback
    return {
      query: params.query,
      answer: typeof parsed === 'string' ? parsed : JSON.stringify(parsed),
      citations: [],
      processingTimeMs: 0,
      modelUsed: 'unknown',
    };
  }

  /**
   * Streaming RAG – invokes the RAG tool and streams the answer token-by-token.
   *
   * @example
   * ```typescript
   * await client.ragStream(
   *   { query: 'Explain Patronus architecture', projectIds: ['proj_abc'] },
   *   (chunk) => process.stdout.write(chunk.content),
   * );
   * ```
   */
  async ragStream(
    params: Omit<RagParams, 'stream'>,
    onChunk: (chunk: StreamChunk) => void,
    onDone?: () => void,
  ): Promise<void> {
    const body: McpJsonRpcRequest = {
      jsonrpc: '2.0',
      id: `${Date.now()}-stream`,
      method: 'tools/call',
      params: {
        name: 'rag',
        arguments: {
          query: params.query,
          projectIds: params.projectIds,
          topK: params.topK ?? 5,
          temperature: params.temperature ?? 0.7,
          stream: true,
          ...(params.model ? { model: params.model } : {}),
        },
      },
    };

    await streamRag({
      url: `${this.config.serverUrl}/mcp`,
      pat: this.config.pat,
      body: JSON.stringify(body),
      onChunk,
      onDone,
      timeoutMs: this.config.timeout,
    });
  }

  /**
   * List all projects the PAT token has access to.
   *
   * @example
   * ```typescript
   * const projects = await client.listProjects();
   * console.log(projects.map(p => p.name));
   * ```
   */
  async listProjects(): Promise<Project[]> {
    const result = await this.callTool('list_projects', {});
    const text = this.extractText(result);
    if (!text) return [];

    const parsed = this.tryParse<Project[]>(text);
    return Array.isArray(parsed) ? parsed : [];
  }

  /**
   * Upload a document to a project.
   * The document will be queued for indexing asynchronously.
   *
   * @example
   * ```typescript
   * const { id } = await client.uploadDocument({
   *   projectId: 'proj_abc',
   *   filename: 'guide.md',
   *   content: fs.readFileSync('guide.md'),
   * });
   * ```
   */
  async uploadDocument(
    params: UploadDocumentParams,
  ): Promise<UploadDocumentResponse> {
    const content =
      Buffer.isBuffer(params.content)
        ? params.content.toString('base64')
        : params.content;

    const result = await this.callTool('upload_document', {
      projectId: params.projectId,
      filename: params.filename,
      content,
      isUrl: params.isUrl ?? false,
    });

    const text = this.extractText(result);
    if (!text) return { id: '', message: 'Upload completed', status: 'PENDING' };

    const parsed = this.tryParse<UploadDocumentResponse>(text);
    if (typeof parsed !== 'string' && parsed.id) return parsed;

    // Parse ID from text response like "Document uploaded. ID: abc123"
    const idMatch = typeof text === 'string' ? text.match(/ID:\s*([\w-]+)/i) : null;
    return {
      id: idMatch?.[1] ?? '',
      message: text,
      status: 'PENDING',
    };
  }

  /**
   * List documents in a project.
   *
   * @example
   * ```typescript
   * const docs = await client.listDocuments('proj_abc');
   * docs.forEach(d => console.log(d.filename, d.status));
   * ```
   */
  async listDocuments(
    projectId: string,
    limit = 20,
  ): Promise<Document[]> {
    const result = await this.callTool('list_documents', { projectId, limit });
    const text = this.extractText(result);
    if (!text) return [];

    const parsed = this.tryParse<Document[]>(text);
    return Array.isArray(parsed) ? parsed : [];
  }

  /**
   * Delete a document and all its embeddings from a project.
   *
   * @example
   * ```typescript
   * await client.deleteDocument('proj_abc', 'doc_xyz');
   * ```
   */
  async deleteDocument(projectId: string, documentId: string): Promise<void> {
    await this.callTool('delete_document', { projectId, documentId });
  }

  /**
   * Get a single document by ID.
   * Returns `null` if not found instead of throwing.
   */
  async getDocument(
    projectId: string,
    documentId: string,
  ): Promise<Document | null> {
    const docs = await this.listDocuments(projectId, 200);
    return docs.find((d) => d.id === documentId) ?? null;
  }

  /**
   * Poll until a document reaches `INDEXED` or `FAILED` status.
   *
   * @param projectId - Project containing the document
   * @param documentId - Document to watch
   * @param intervalMs - Polling interval (default 3000)
   * @param timeoutMs - Max wait time (default 120000)
   */
  async waitForIndexing(
    projectId: string,
    documentId: string,
    intervalMs = 3_000,
    timeoutMs = 120_000,
  ): Promise<Document> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const doc = await this.getDocument(projectId, documentId);
      if (!doc) throw new NotFoundError('Document', documentId);
      if (doc.status === 'INDEXED' || doc.status === 'FAILED') return doc;
      await new Promise((r) => setTimeout(r, intervalMs));
    }

    throw new PatronusError(
      `Document ${documentId} did not finish indexing within ${timeoutMs}ms`,
      'INDEXING_TIMEOUT',
    );
  }

  /**
   * Quick connectivity check – returns `true` if the server is reachable
   * with the provided credentials.
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.listProjects();
      return true;
    } catch {
      return false;
    }
  }
}
