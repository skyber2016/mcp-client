#!/usr/bin/env node
import EventSource from 'eventsource';
import axios from 'axios';
import * as readline from 'readline';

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

let sessionId: string | null = null;
const messageQueue: any[] = [];

// 1. Setup SSE Connection
const eventSource = new EventSource(sseUrl, {
  headers: {
    Authorization: `Bearer ${pat}`
  }
});

eventSource.addEventListener('endpoint', (event: any) => {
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
    } else {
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
  } catch (e) {
    console.error('Failed to parse endpoint event:', e);
  }
});

eventSource.onmessage = (event: any) => {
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
  if (!line.trim()) return;
  try {
    const msg = JSON.parse(line);
    if (sessionId) {
      sendMessage(msg, sessionId);
    } else {
      messageQueue.push(msg);
    }
  } catch (e) {
    console.error('Invalid JSON received on stdin:', line);
  }
});

function sendMessage(msg: any, id: string | null) {
  if (!id) return;
  axios.post(`${messagesUrl}?sessionId=${id}`, msg, {
    headers: {
      'Authorization': `Bearer ${pat}`,
      'Content-Type': 'application/json'
    }
  }).catch(err => {
    console.error('Failed to send message to Patronus:', err.message);
  });
}
