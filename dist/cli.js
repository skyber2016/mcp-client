#!/usr/bin/env node
"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const axios_1 = __importDefault(require("axios"));
const readline = __importStar(require("readline"));
// ── Config ─────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const serverUrl = args[0] || process.env.PATRONUS_URL || 'http://localhost:3000';
const pat = args[1] || process.env.PATRONUS_PAT;
if (!pat) {
    process.stderr.write('Error: PAT is required. Pass as 2nd argument or set PATRONUS_PAT env var.\n');
    process.exit(1);
}
const baseUrl = serverUrl.replace(/\/$/, '');
const mcpUrl = `${baseUrl}/mcp`;
// ── Axios client ────────────────────────────────────────────────────────────
const http = axios_1.default.create({
    baseURL: mcpUrl,
    headers: {
        Authorization: `Bearer ${pat}`,
        'Content-Type': 'application/json',
    },
    // Allow large streamed responses
    responseType: 'stream',
    // No timeout on streaming requests
    timeout: 0,
});
// ── SSE parser ──────────────────────────────────────────────────────────────
/**
 * Parse an SSE stream and call onEvent for each complete event.
 * SSE format:
 *   event: <name>\n
 *   data: <json>\n
 *   \n
 */
function parseSseStream(stream, onEvent, onEnd, onError) {
    let buffer = '';
    let eventName = 'message';
    stream.on('data', (chunk) => {
        buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? ''; // keep incomplete last line
        for (const line of lines) {
            if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
            }
            else if (line.startsWith('data:')) {
                const data = line.slice(5).trim();
                onEvent(eventName, data);
                eventName = 'message'; // reset after each data line
            }
            else if (line === '') {
                // blank line = end of event block; already emitted above
            }
        }
    });
    stream.on('end', onEnd);
    stream.on('error', onError);
}
// ── Send one JSON-RPC message and stream back events ────────────────────────
async function sendMessage(message) {
    try {
        const response = await http.post(mcpUrl, message, {
            headers: { Accept: 'text/event-stream' },
        });
        await new Promise((resolve, reject) => {
            parseSseStream(response.data, (event, data) => {
                // Forward each SSE event as a JSON line on stdout
                try {
                    const parsed = JSON.parse(data);
                    process.stdout.write(JSON.stringify(parsed) + '\n');
                }
                catch {
                    // Not JSON (e.g. [DONE] sentinel) – ignore or forward raw
                    if (data !== '[DONE]') {
                        process.stdout.write(data + '\n');
                    }
                }
            }, resolve, reject);
        });
    }
    catch (err) {
        const status = err?.response?.status;
        const body = err?.response?.data;
        const errMsg = `MCP request failed (HTTP ${status ?? 'N/A'}): ${err.message}`;
        process.stderr.write(errMsg + '\n');
        if (body && typeof body === 'object') {
            process.stderr.write(JSON.stringify(body) + '\n');
        }
        // Send a valid JSON-RPC error back so the client doesn't hang
        if (message && message.id) {
            process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: message.id,
                error: {
                    code: -32603,
                    message: errMsg,
                },
            }) + '\n');
        }
    }
}
// ── STDIN reader ────────────────────────────────────────────────────────────
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
});
rl.on('line', async (line) => {
    if (!line.trim())
        return;
    try {
        const msg = JSON.parse(line);
        await sendMessage(msg);
    }
    catch {
        process.stderr.write(`Invalid JSON received on stdin: ${line}\n`);
    }
});
rl.on('close', () => {
    process.exit(0);
});
//# sourceMappingURL=cli.js.map