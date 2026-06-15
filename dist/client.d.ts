import { PatronusConfig, SearchParams, SearchResponse, RagParams, RagResponse, Project, Document, UploadDocumentParams, UploadDocumentResponse, StreamChunk } from './types';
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
export declare class PatronusMcpClient {
    private readonly http;
    private readonly config;
    constructor(config: PatronusConfig);
    /** Map an AxiosError into the appropriate Patronus SDK error */
    private mapAxiosError;
    /** Determines whether an error should trigger a retry */
    private isRetryable;
    /** Exponential back-off sleep */
    private delay;
    /**
     * Call an MCP tool via JSON-RPC POST /mcp.
     * Retries on transient errors up to maxRetries times.
     */
    private callTool;
    /** Extract and parse the first text content from a tool result */
    private extractText;
    /** Try JSON.parse; return the raw string on failure */
    private tryParse;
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
    search(params: SearchParams): Promise<SearchResponse>;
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
    rag(params: Omit<RagParams, 'stream'>): Promise<RagResponse>;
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
    ragStream(params: Omit<RagParams, 'stream'>, onChunk: (chunk: StreamChunk) => void, onDone?: () => void): Promise<void>;
    /**
     * List all projects the PAT token has access to.
     *
     * @example
     * ```typescript
     * const projects = await client.listProjects();
     * console.log(projects.map(p => p.name));
     * ```
     */
    listProjects(): Promise<Project[]>;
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
    uploadDocument(params: UploadDocumentParams): Promise<UploadDocumentResponse>;
    /**
     * List documents in a project.
     *
     * @example
     * ```typescript
     * const docs = await client.listDocuments('proj_abc');
     * docs.forEach(d => console.log(d.filename, d.status));
     * ```
     */
    listDocuments(projectId: string, limit?: number): Promise<Document[]>;
    /**
     * Delete a document and all its embeddings from a project.
     *
     * @example
     * ```typescript
     * await client.deleteDocument('proj_abc', 'doc_xyz');
     * ```
     */
    deleteDocument(projectId: string, documentId: string): Promise<void>;
    /**
     * Get a single document by ID.
     * Returns `null` if not found instead of throwing.
     */
    getDocument(projectId: string, documentId: string): Promise<Document | null>;
    /**
     * Poll until a document reaches `INDEXED` or `FAILED` status.
     *
     * @param projectId - Project containing the document
     * @param documentId - Document to watch
     * @param intervalMs - Polling interval (default 3000)
     * @param timeoutMs - Max wait time (default 120000)
     */
    waitForIndexing(projectId: string, documentId: string, intervalMs?: number, timeoutMs?: number): Promise<Document>;
    /**
     * Quick connectivity check – returns `true` if the server is reachable
     * with the provided credentials.
     */
    healthCheck(): Promise<boolean>;
}
//# sourceMappingURL=client.d.ts.map