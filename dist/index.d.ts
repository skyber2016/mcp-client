/**
 * @patronus/mcp-client
 * MCP Client SDK for the Patronus Knowledge Gateway.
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
 * ```
 */
export { PatronusMcpClient } from './client';
export { streamRag } from './stream';
export type { StreamOptions, StreamChunkCallback, StreamDoneCallback, StreamErrorCallback } from './stream';
export * from './types';
export * from './errors';
//# sourceMappingURL=index.d.ts.map