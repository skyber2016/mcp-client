import { StreamChunk } from './types';
import { McpError, NetworkError } from './errors';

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
export async function streamRag(options: StreamOptions): Promise<void> {
  const { url, pat, body, onChunk, onDone, onError, timeoutMs = 120_000 } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${pat}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      },
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new McpError(
        `Stream request failed with HTTP ${response.status}`,
        response.status,
      );
    }

    const contentType = response.headers.get('content-type') ?? '';

    // ── Non-streaming fallback (server returned JSON) ─────────────
    if (!contentType.includes('event-stream')) {
      const json = await response.json() as { result?: { content?: Array<{ text?: string }> } };
      const text =
        json?.result?.content?.[0]?.text ??
        JSON.stringify(json);
      onChunk({ type: 'text', content: text });
      onDone?.();
      return;
    }

    // ── SSE streaming path ─────────────────────────────────────────
    if (!response.body) {
      throw new NetworkError('Response body is null for streaming request');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Parse SSE lines
      const lines = buffer.split('\n');
      // Keep the last (possibly incomplete) line in the buffer
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue; // comment / keepalive

        if (trimmed.startsWith('data: ')) {
          const data = trimmed.slice(6);
          if (data === '[DONE]') {
            onDone?.();
            return;
          }

          try {
            const parsed = JSON.parse(data) as {
              type?: string;
              content?: string;
              complete?: boolean;
              error?: { message: string };
            };

            if (parsed.error) {
              const err = new McpError(parsed.error.message);
              onChunk({ type: 'error', content: parsed.error.message });
              onError?.(err);
              return;
            }

            if (parsed.complete) {
              onDone?.();
              return;
            }

            if (parsed.content) {
              onChunk({ type: 'text', content: parsed.content });
            }
          } catch {
            // Non-JSON line – treat as raw text
            if (data) onChunk({ type: 'text', content: data });
          }
        }
      }
    }

    onDone?.();
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      const timeoutErr = new NetworkError(
        `Stream timed out after ${timeoutMs}ms`,
        err,
      );
      onError?.(timeoutErr);
      throw timeoutErr;
    }
    const wrapped =
      err instanceof Error ? err : new NetworkError(String(err), err);
    onError?.(wrapped);
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}
