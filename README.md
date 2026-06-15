# @duynh0308/patronus-mcp

[![npm version](https://img.shields.io/npm/v/@duynh0308/patronus-mcp.svg)](https://www.npmjs.com/package/@duynh0308/patronus-mcp)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)
[![Node >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org)

**MCP Client SDK for Patronus Knowledge Gateway** – TypeScript-first library for AI agents, custom scripts, and integrations that need semantic search, RAG, and document management via Personal Access Tokens (PATs).

---

## Features

- 🔍 **Semantic Search** – vector search across one or more projects
- 🤖 **RAG** – retrieval-augmented generation with citations
- 📡 **Streaming RAG** – real-time token-by-token answers
- 📁 **Document Management** – upload, list, delete, wait-for-indexing
- 🔁 **Auto-retry** – exponential back-off on transient errors
- 🔒 **PAT Auth** – secure Personal Access Token authentication
- 💪 **Full TypeScript** – complete type definitions, no `any` in public API

---

## Installation

```bash
npm install @duynh0308/patronus-mcp
# or
pnpm add @duynh0308/patronus-mcp
# or
yarn add @duynh0308/patronus-mcp
```

**Requirements:** Node.js ≥ 18 (uses native `fetch` for streaming).

---

## Quick Start

```typescript
import { PatronusMcpClient } from '@duynh0308/patronus-mcp';

const client = new PatronusMcpClient({
  serverUrl: 'http://localhost:3000',
  pat: 'patronus_pat_xxxxx',
});

// List accessible projects
const projects = await client.listProjects();
console.log(projects.map(p => p.name));

// Semantic search
const results = await client.search({
  query: 'how to deploy to production',
  projectIds: projects.map(p => p.id),
  topK: 10,
});

// RAG query
const { answer, citations } = await client.rag({
  query: 'What is the refund policy?',
  projectIds: [projects[0].id],
});
console.log(answer);
console.log('Sources:', citations.map(c => c.filename));
```

---

## API Reference

### `new PatronusMcpClient(config)`

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `serverUrl` | `string` | — | Base URL of the Patronus server |
| `pat` | `string` | — | Personal Access Token |
| `timeout` | `number` | `60000` | Request timeout in ms |
| `maxRetries` | `number` | `3` | Max retry attempts on transient errors |
| `retryDelay` | `number` | `1000` | Base delay between retries (exponential) |

---

### `client.listProjects()`

List all projects accessible with the PAT token.

```typescript
const projects: Project[] = await client.listProjects();
```

---

### `client.search(params)`

Semantic search across one or more projects.

```typescript
const response: SearchResponse = await client.search({
  query: string,           // search query
  projectIds: string[],   // project IDs to search
  topK?: number,          // max results (default: 10)
  scoreThreshold?: number // min similarity score 0–1 (default: 0)
});
```

---

### `client.rag(params)`

RAG query – retrieves context and generates an AI-grounded answer.

```typescript
const response: RagResponse = await client.rag({
  query: string,           // question to answer
  projectIds: string[],   // context projects
  topK?: number,          // context chunks (default: 5)
  temperature?: number,   // LLM temperature (default: 0.7)
  model?: string,         // override LLM model
});

console.log(response.answer);
console.log(response.citations);   // Citation[]
console.log(response.modelUsed);
```

---

### `client.ragStream(params, onChunk, onDone?)`

Streaming RAG – receive answer tokens as they are generated.

```typescript
await client.ragStream(
  {
    query: 'Explain the architecture in detail',
    projectIds: ['proj_abc'],
    topK: 5,
    temperature: 0.7,
  },
  (chunk: StreamChunk) => {
    process.stdout.write(chunk.content);
  },
  () => console.log('\n[Done]'),
);
```

---

### `client.uploadDocument(params)`

Upload a document (text, Buffer, or URL) to a project. Indexing happens asynchronously.

```typescript
const { id } = await client.uploadDocument({
  projectId: string,      // target project
  filename: string,       // display filename
  content: string | Buffer, // file content or URL
  isUrl?: boolean,        // if true, content is a URL
});
```

---

### `client.listDocuments(projectId, limit?)`

List documents in a project.

```typescript
const docs: Document[] = await client.listDocuments('proj_abc', 50);
```

---

### `client.deleteDocument(projectId, documentId)`

Delete a document and all its embeddings.

```typescript
await client.deleteDocument('proj_abc', 'doc_xyz');
```

---

### `client.getDocument(projectId, documentId)`

Find a single document by ID. Returns `null` if not found.

```typescript
const doc: Document | null = await client.getDocument('proj_abc', 'doc_xyz');
```

---

### `client.waitForIndexing(projectId, documentId, intervalMs?, timeoutMs?)`

Poll until a document reaches `INDEXED` or `FAILED` status.

```typescript
const { id } = await client.uploadDocument({ ... });
const doc = await client.waitForIndexing('proj_abc', id);
if (doc.status === 'INDEXED') {
  console.log('Ready to search!');
}
```

---

### `client.healthCheck()`

Check if the server is reachable with the provided credentials.

```typescript
const ok: boolean = await client.healthCheck();
```

---

## Error Handling

All errors extend `PatronusError`:

```typescript
import {
  PatronusError,
  AuthenticationError,  // 401 – invalid/expired PAT
  PermissionError,      // 403 – access denied
  NotFoundError,        // 404 – resource not found
  RateLimitError,       // 429 – too many requests
  McpError,             // MCP JSON-RPC error
  NetworkError,         // network/timeout error
  MaxRetriesExceededError, // all retries failed
} from '@duynh0308/patronus-mcp';

try {
  await client.listProjects();
} catch (error) {
  if (error instanceof AuthenticationError) {
    console.error('Invalid or expired PAT');
  } else if (error instanceof PermissionError) {
    console.error('No access to this resource');
  } else if (error instanceof RateLimitError) {
    console.error('Slow down! Rate limit hit.');
  } else if (error instanceof PatronusError) {
    console.error(`Error ${error.statusCode}: ${error.message}`);
  }
}
```

---

## Complete Example

```typescript
import { PatronusMcpClient, AuthenticationError } from '@duynh0308/patronus-mcp';
import * as fs from 'fs';

async function main() {
  const client = new PatronusMcpClient({
    serverUrl: process.env.PATRONUS_URL ?? 'http://localhost:3000',
    pat: process.env.PATRONUS_PAT ?? '',
    maxRetries: 3,
  });

  // Health check
  if (!(await client.healthCheck())) {
    throw new Error('Cannot reach Patronus server');
  }

  // Get projects
  const projects = await client.listProjects();
  const projectIds = projects.map(p => p.id);
  console.log(`Loaded ${projects.length} projects`);

  // Upload a document
  const { id: docId } = await client.uploadDocument({
    projectId: projectIds[0],
    filename: 'guide.md',
    content: fs.readFileSync('guide.md'),
  });

  // Wait for indexing
  const doc = await client.waitForIndexing(projectIds[0], docId);
  console.log(`Document status: ${doc.status}`);

  // Search
  const { results, total } = await client.search({
    query: 'getting started guide',
    projectIds,
    topK: 5,
  });
  console.log(`Found ${total} results`);

  // RAG with streaming
  console.log('\nStreaming answer:\n');
  await client.ragStream(
    { query: 'How do I get started?', projectIds, topK: 3 },
    (chunk) => process.stdout.write(chunk.content),
    () => console.log('\n[Done]'),
  );
}

main().catch(console.error);
```

---

## Examples

See the [`examples/`](../../examples/typescript/) directory:

- [`basic-usage.ts`](../../examples/typescript/basic-usage.ts) – search, RAG, document management
- [`rag-streaming.ts`](../../examples/typescript/rag-streaming.ts) – real-time streaming RAG
- [`custom-agent.ts`](../../examples/typescript/custom-agent.ts) – simple Q&A agent

---

## License

ISC © Patronus Team
