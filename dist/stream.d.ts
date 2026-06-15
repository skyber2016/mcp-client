import { StreamChunk } from './types';
/** Callback invoked for each streamed chunk */
export type StreamChunkCallback = (chunk: StreamChunk) => void;
/** Callback invoked when the stream completes */
export type StreamDoneCallback = () => void;
/** Callback invoked when an error terminates the stream */
export type StreamErrorCallback = (err: Error) => void;
export interface StreamOptions {
    url: string;
    pat: string;
    body: string;
    onChunk: StreamChunkCallback;
    onDone?: StreamDoneCallback;
    onError?: StreamErrorCallback;
    /** Abort the stream after this many ms (default: 120_000) */
    timeoutMs?: number;
}
/**
 * Opens an HTTP POST/SSE stream to the Patronus MCP endpoint.
 *
 * Uses Node.js built-in `fetch` (Node 18+) to POST the JSON-RPC body,
 * then reads the `text/event-stream` response incrementally.
 *
 * Falls back gracefully if the server does not send a stream by treating
 * the full body as a single text chunk.
 */
export declare function streamRag(options: StreamOptions): Promise<void>;
//# sourceMappingURL=stream.d.ts.map