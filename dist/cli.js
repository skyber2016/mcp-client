#!/usr/bin/env node
"use strict";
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
const eventsource_1 = __importDefault(require("eventsource"));
const axios_1 = __importDefault(require("axios"));
const readline = __importStar(require("readline"));
const args = process.argv.slice(2);
const serverUrl = args[0] || process.env.PATRONUS_URL || 'http://localhost:3000';
const pat = args[1] || process.env.PATRONUS_PAT;
if (!pat) {
    console.error('Error: PAT is required. Pass as 2nd argument or set PATRONUS_PAT env var.');
    process.exit(1);
}
// Remove trailing slash
const baseUrl = serverUrl.replace(/\/$/, '');
const sseUrl = `${baseUrl}/mcp/sse`;
const messagesUrl = `${baseUrl}/mcp/messages`;
let sessionId = null;
const messageQueue = [];
// 1. Setup SSE Connection
const eventSource = new eventsource_1.default(sseUrl, {
    headers: {
        Authorization: `Bearer ${pat}`
    }
});
eventSource.addEventListener('endpoint', (event) => {
    try {
        const uri = event.data;
        // Extract sessionId from URI if needed, or patronus returns sessionId in endpoint?
        // Actually, Patronus MCP controller returns a URI string or JSON?
        // In Phase 5: "Copy sessionId from endpoint event, then: curl -X POST ...?sessionId=<id>"
        // Standard MCP returns an endpoint URI like `/mcp/messages?sessionId=123`.
        // Let's just parse the URI from the endpoint event.
        // In standard MCP, the endpoint event contains the full URL or relative path to post messages to.
        let endpointUrl = '';
        if (uri.startsWith('http')) {
            endpointUrl = uri;
        }
        else {
            // Just extract sessionId from the uri string and construct URL
            const urlObj = new URL(uri, baseUrl);
            endpointUrl = urlObj.toString();
            sessionId = urlObj.searchParams.get('sessionId');
        }
        if (!sessionId && uri.includes('sessionId=')) {
            sessionId = uri.split('sessionId=')[1].split('&')[0];
        }
        // Flush queue
        while (messageQueue.length > 0) {
            const msg = messageQueue.shift();
            sendMessage(msg, sessionId);
        }
    }
    catch (e) {
        console.error('Failed to parse endpoint event:', e);
    }
});
eventSource.onmessage = (event) => {
    // Forward SSE messages to stdout
    // Must be exactly one JSON string per line
    if (event.data) {
        process.stdout.write(event.data + '\n');
    }
};
eventSource.onerror = (err) => {
    console.error('SSE Connection Error:', err);
};
// 2. Setup STDIO reader
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
});
rl.on('line', (line) => {
    if (!line.trim())
        return;
    try {
        const msg = JSON.parse(line);
        if (sessionId) {
            sendMessage(msg, sessionId);
        }
        else {
            messageQueue.push(msg);
        }
    }
    catch (e) {
        console.error('Invalid JSON received on stdin:', line);
    }
});
function sendMessage(msg, id) {
    if (!id)
        return;
    axios_1.default.post(`${messagesUrl}?sessionId=${id}`, msg, {
        headers: {
            'Authorization': `Bearer ${pat}`,
            'Content-Type': 'application/json'
        }
    }).catch(err => {
        console.error('Failed to send message to Patronus:', err.message);
    });
}
//# sourceMappingURL=cli.js.map