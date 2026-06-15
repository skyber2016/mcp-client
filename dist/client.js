"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PatronusMcpClient = void 0;
const axios_1 = __importDefault(require("axios"));
const errors_1 = require("./errors");
const stream_1 = require("./stream");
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
class PatronusMcpClient {
    constructor(config) {
        this.config = {
            timeout: 60000,
            maxRetries: 3,
            retryDelay: 1000,
            ...config,
        };
        this.http = axios_1.default.create({
            baseURL: this.config.serverUrl,
            timeout: this.config.timeout,
            headers: {
                Authorization: `Bearer ${this.config.pat}`,
                'Content-Type': 'application/json',
                'User-Agent': '@patronus/mcp-client/1.0.0',
            },
        });
        this.http.interceptors.response.use((r) => r, (err) => { throw this.mapAxiosError(err); });
    }
    // ─────────────────────────────────────────────────────────────────
    // Private helpers
    // ─────────────────────────────────────────────────────────────────
    /** Map an AxiosError into the appropriate Patronus SDK error */
    mapAxiosError(error) {
        const status = error.response?.status;
        const data = error.response?.data;
        const msg = data?.message ?? error.message;
        if (!error.response) {
            throw new errors_1.NetworkError(`Network error: ${error.message}`, error);
        }
        if (status === 401)
            throw new errors_1.AuthenticationError(msg);
        if (status === 403)
            throw new errors_1.PermissionError(msg);
        if (status === 404)
            throw new errors_1.NotFoundError('Resource', msg);
        if (status === 429)
            throw new errors_1.RateLimitError(msg);
        throw new errors_1.PatronusError(msg, 'API_ERROR', status, error);
    }
    /** Determines whether an error should trigger a retry */
    isRetryable(err) {
        if (err instanceof errors_1.AuthenticationError)
            return false;
        if (err instanceof errors_1.PermissionError)
            return false;
        if (err instanceof errors_1.McpError)
            return false;
        return true;
    }
    /** Exponential back-off sleep */
    delay(attempt) {
        const ms = this.config.retryDelay * Math.pow(2, attempt);
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    /**
     * Call an MCP tool via JSON-RPC POST /mcp.
     * Retries on transient errors up to maxRetries times.
     */
    async callTool(toolName, args, attempt = 0) {
        const request = {
            jsonrpc: '2.0',
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            method: 'tools/call',
            params: { name: toolName, arguments: args },
        };
        try {
            const { data } = await this.http.post('/mcp', request);
            if (data.error) {
                throw new errors_1.McpError(data.error.message, data.error.code);
            }
            return data.result ?? {};
        }
        catch (err) {
            if (this.isRetryable(err) && attempt < this.config.maxRetries) {
                await this.delay(attempt);
                return this.callTool(toolName, args, attempt + 1);
            }
            if (attempt >= this.config.maxRetries && !(err instanceof errors_1.PatronusError)) {
                throw new errors_1.MaxRetriesExceededError(attempt, err);
            }
            throw err;
        }
    }
    /** Extract and parse the first text content from a tool result */
    extractText(result) {
        return result?.content?.[0]?.text ?? null;
    }
    /** Try JSON.parse; return the raw string on failure */
    tryParse(text) {
        try {
            return JSON.parse(text);
        }
        catch {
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
    async search(params) {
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
        const parsed = this.tryParse(text);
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
    async rag(params) {
        const result = await this.callTool('rag', {
            query: params.query,
            projectIds: params.projectIds,
            topK: params.topK ?? 5,
            temperature: params.temperature ?? 0.7,
            ...(params.model ? { model: params.model } : {}),
        });
        const text = this.extractText(result);
        if (!text) {
            throw new errors_1.McpError('RAG tool returned no content');
        }
        const parsed = this.tryParse(text);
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
    async ragStream(params, onChunk, onDone) {
        const body = {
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
        await (0, stream_1.streamRag)({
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
    async listProjects() {
        const result = await this.callTool('list_projects', {});
        const text = this.extractText(result);
        if (!text)
            return [];
        const parsed = this.tryParse(text);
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
    async uploadDocument(params) {
        const content = Buffer.isBuffer(params.content)
            ? params.content.toString('base64')
            : params.content;
        const result = await this.callTool('upload_document', {
            projectId: params.projectId,
            filename: params.filename,
            content,
            isUrl: params.isUrl ?? false,
        });
        const text = this.extractText(result);
        if (!text)
            return { id: '', message: 'Upload completed', status: 'PENDING' };
        const parsed = this.tryParse(text);
        if (typeof parsed !== 'string' && parsed.id)
            return parsed;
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
    async listDocuments(projectId, limit = 20) {
        const result = await this.callTool('list_documents', { projectId, limit });
        const text = this.extractText(result);
        if (!text)
            return [];
        const parsed = this.tryParse(text);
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
    async deleteDocument(projectId, documentId) {
        await this.callTool('delete_document', { projectId, documentId });
    }
    /**
     * Get a single document by ID.
     * Returns `null` if not found instead of throwing.
     */
    async getDocument(projectId, documentId) {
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
    async waitForIndexing(projectId, documentId, intervalMs = 3000, timeoutMs = 120000) {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            const doc = await this.getDocument(projectId, documentId);
            if (!doc)
                throw new errors_1.NotFoundError('Document', documentId);
            if (doc.status === 'INDEXED' || doc.status === 'FAILED')
                return doc;
            await new Promise((r) => setTimeout(r, intervalMs));
        }
        throw new errors_1.PatronusError(`Document ${documentId} did not finish indexing within ${timeoutMs}ms`, 'INDEXING_TIMEOUT');
    }
    /**
     * Quick connectivity check – returns `true` if the server is reachable
     * with the provided credentials.
     */
    async healthCheck() {
        try {
            await this.listProjects();
            return true;
        }
        catch {
            return false;
        }
    }
}
exports.PatronusMcpClient = PatronusMcpClient;
//# sourceMappingURL=client.js.map