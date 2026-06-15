#!/usr/bin/env node
/**
 * Patronus MCP CLI – Streamable HTTP transport bridge
 *
 * Usage:
 *   patronus-mcp <serverUrl> <pat>
 *   patronus-mcp http://localhost:3000 patronus_pat_xxxxx
 *
 * Environment variables (alternative to positional args):
 *   PATRONUS_URL  – base URL of the Patronus backend
 *   PATRONUS_PAT  – Personal Access Token
 *
 * Transport: MCP Streamable HTTP
 *   • Reads JSON-RPC messages from stdin (one per line)
 *   • POSTs each message to POST /mcp/sse with Accept: text/event-stream
 *   • Streams SSE events back to stdout (one JSON line per event)
 *   • Handles initialize / tools/list / tools/call / notifications
 */
export {};
//# sourceMappingURL=cli.d.ts.map