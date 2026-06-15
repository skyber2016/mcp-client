/**
 * Configuration for PatronusMcpClient.
 */
export interface PatronusConfig {
    /** Base URL of the Patronus server, e.g. http://localhost:3000 */
    serverUrl: string;
    /** Personal Access Token issued from the Patronus dashboard */
    pat: string;
    /** Request timeout in milliseconds (default: 60000) */
    timeout?: number;
    /** Maximum number of retry attempts on transient errors (default: 3) */
    maxRetries?: number;
    /** Base delay in milliseconds between retries (default: 1000, exponential back-off) */
    retryDelay?: number;
}
/** Parameters for semantic search */
export interface SearchParams {
    query: string;
    projectIds: string[];
    /** Number of top results to return (default: 10) */
    topK?: number;
    /** Minimum similarity score 0–1 (default: 0) */
    scoreThreshold?: number;
}
/** Parameters for RAG (Retrieval-Augmented Generation) queries */
export interface RagParams {
    query: string;
    projectIds: string[];
    /** Number of context chunks to retrieve (default: 5) */
    topK?: number;
    /** LLM temperature 0–1 (default: 0.7) */
    temperature?: number;
    /** Enable streaming (use ragStream() instead) */
    stream?: boolean;
    /** Override LLM model name */
    model?: string;
}
/** A single chunk returned from semantic search */
export interface SearchResultChunk {
    chunkId: string;
    documentId: string;
    filename: string;
    content: string;
    score: number;
    metadata?: Record<string, unknown>;
    projectId: string;
    chunkIndex?: number;
}
/** Full response from a semantic search call */
export interface SearchResponse {
    query: string;
    results: SearchResultChunk[];
    total: number;
    processingTimeMs: number;
    fromCache?: boolean;
    projectIdsSearched?: string[];
}
/** A document citation attached to a RAG answer */
export interface Citation {
    chunkId: string;
    documentId: string;
    filename: string;
    content: string;
    score: number;
    projectId: string;
}
/** Full response from a RAG query */
export interface RagResponse {
    query: string;
    answer: string;
    citations: Citation[];
    processingTimeMs: number;
    totalTokens?: number;
    modelUsed: string;
    fromCache?: boolean;
    warning?: string;
}
/** A project the PAT token has access to */
export interface Project {
    id: string;
    name: string;
    description?: string;
    isLibrary: boolean;
    ownerId?: string;
    ownerEmail?: string;
    createdAt: string;
    role: 'VIEWER' | 'EDITOR' | 'ADMIN';
    _count?: {
        documents?: number;
        members?: number;
    };
}
/** A document inside a project */
export interface Document {
    id: string;
    projectId: string;
    filename: string;
    size: number;
    mimeType: string;
    status: IndexStatus;
    createdAt: string;
    indexedAt?: string;
    chunksCount?: number;
    error?: string;
}
/** Possible indexing states for a document */
export type IndexStatus = 'PENDING' | 'PROCESSING' | 'INDEXED' | 'FAILED';
/** Parameters for uploading a document */
export interface UploadDocumentParams {
    projectId: string;
    filename: string;
    /** Text content, base64 string, Buffer, or URL */
    content: string | Buffer;
    /** If true, `content` is treated as a URL to fetch */
    isUrl?: boolean;
}
/** Response from a document upload */
export interface UploadDocumentResponse {
    id: string;
    message: string;
    status: 'PENDING' | 'PROCESSING';
}
/** Raw MCP JSON-RPC 2.0 request */
export interface McpJsonRpcRequest {
    jsonrpc: '2.0';
    id: number | string;
    method: string;
    params?: unknown;
}
/** Raw MCP JSON-RPC 2.0 response */
export interface McpJsonRpcResponse {
    jsonrpc: '2.0';
    id: number | string;
    result?: unknown;
    error?: {
        code: number;
        message: string;
        data?: unknown;
    };
}
/** A single chunk emitted during a streaming RAG response */
export interface StreamChunk {
    type: 'text' | 'error' | 'done';
    content: string;
}
/** MCP tool result shape (content array from tools/call) */
export interface McpToolResult {
    content?: Array<{
        type?: string;
        text?: string;
    }>;
    isError?: boolean;
}
//# sourceMappingURL=types.d.ts.map