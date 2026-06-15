import { PatronusMcpClient } from '../client';
import {
  AuthenticationError,
  PermissionError,
  NotFoundError,
  RateLimitError,
  McpError,
} from '../errors';
import MockAdapter from 'axios-mock-adapter';

class TestClient extends PatronusMcpClient {
  getHttp() { return (this as any).http as import('axios').AxiosInstance; }
}

const BASE_URL = 'http://localhost:3000';
const PAT = 'test_pat_abc123';

const makeRpcResponse = (result: unknown) => ({
  jsonrpc: '2.0', id: 1, result,
});
const makeRpcError = (message: string, code = -32000) => ({
  jsonrpc: '2.0', id: 1, error: { code, message },
});
const makeToolResult = (text: string) =>
  makeRpcResponse({ content: [{ type: 'text', text }] });

describe('PatronusMcpClient', () => {
  let client: TestClient;
  let mock: MockAdapter;

  beforeEach(() => {
    client = new TestClient({ serverUrl: BASE_URL, pat: PAT, maxRetries: 0 });
    mock = new MockAdapter(client.getHttp());
  });
  afterEach(() => { mock.restore(); });

  describe('constructor', () => {
    it('creates client with required config', () => {
      expect(client).toBeInstanceOf(PatronusMcpClient);
    });
    it('sets Authorization header with PAT', () => {
      const defaults = (client as any).http.defaults.headers;
      expect(defaults.Authorization).toBe(`Bearer ${PAT}`);
    });
    it('applies default timeout', () => {
      const c = new PatronusMcpClient({ serverUrl: BASE_URL, pat: PAT });
      expect((c as any).config.timeout).toBe(60_000);
    });
    it('overrides defaults with provided values', () => {
      const c = new PatronusMcpClient({ serverUrl: BASE_URL, pat: PAT, timeout: 5_000, maxRetries: 1, retryDelay: 500 });
      expect((c as any).config.timeout).toBe(5_000);
      expect((c as any).config.maxRetries).toBe(1);
      expect((c as any).config.retryDelay).toBe(500);
    });
  });

  describe('HTTP error mapping', () => {
    it('maps 401 to AuthenticationError', async () => {
      mock.onPost('/mcp').reply(401, { message: 'Invalid token' });
      await expect(client.listProjects()).rejects.toThrow(AuthenticationError);
    });
    it('maps 403 to PermissionError', async () => {
      mock.onPost('/mcp').reply(403, { message: 'Forbidden' });
      await expect(client.listProjects()).rejects.toThrow(PermissionError);
    });
    it('maps 404 to NotFoundError', async () => {
      mock.onPost('/mcp').reply(404, { message: 'Not found' });
      await expect(client.listProjects()).rejects.toThrow(NotFoundError);
    });
    it('maps 429 to RateLimitError', async () => {
      mock.onPost('/mcp').reply(429, { message: 'Too many requests' });
      await expect(client.listProjects()).rejects.toThrow(RateLimitError);
    });
    it('maps MCP JSON-RPC error to McpError', async () => {
      mock.onPost('/mcp').reply(200, makeRpcError('tool failed'));
      await expect(client.listProjects()).rejects.toThrow(McpError);
    });
  });

  describe('listProjects()', () => {
    it('returns a list of projects', async () => {
      const projects = [
        { id: 'p1', name: 'Alpha', isLibrary: false, role: 'EDITOR', createdAt: '' },
        { id: 'p2', name: 'Beta', isLibrary: true, role: 'VIEWER', createdAt: '' },
      ];
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify(projects)));
      const result = await client.listProjects();
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('Alpha');
    });
    it('returns empty array when content is missing', async () => {
      mock.onPost('/mcp').reply(200, makeRpcResponse({}));
      expect(await client.listProjects()).toEqual([]);
    });
    it('returns empty array when JSON is not an array', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult('{"error":"none"}'));
      expect(await client.listProjects()).toEqual([]);
    });
  });

  describe('search()', () => {
    it('returns parsed search response', async () => {
      const response = {
        query: 'test', results: [{ chunkId:'c1', documentId:'d1', filename:'doc.md', content:'Hello', score:0.95, projectId:'p1' }],
        total: 1, processingTimeMs: 42,
      };
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify(response)));
      const result = await client.search({ query: 'test', projectIds: ['p1'] });
      expect(result.total).toBe(1);
      expect(result.results[0].score).toBe(0.95);
    });
    it('wraps array result in SearchResponse shape', async () => {
      const chunks = [{ chunkId:'c1', filename:'f.md', content:'x', score:0.8, projectId:'p1', documentId:'d1' }];
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify(chunks)));
      const result = await client.search({ query: 'q', projectIds: ['p1'] });
      expect(result.results).toHaveLength(1);
      expect(result.total).toBe(1);
    });
    it('returns empty response when content is missing', async () => {
      mock.onPost('/mcp').reply(200, makeRpcResponse({}));
      const result = await client.search({ query: 'q', projectIds: [] });
      expect(result.results).toEqual([]);
    });
  });

  describe('rag()', () => {
    it('returns parsed RAG response', async () => {
      const response = { query: 'What is Patronus?', answer: 'A knowledge gateway.', citations: [], processingTimeMs: 500, modelUsed: 'llama3.2' };
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify(response)));
      const result = await client.rag({ query: 'What is Patronus?', projectIds: ['p1'] });
      expect(result.answer).toBe('A knowledge gateway.');
      expect(result.modelUsed).toBe('llama3.2');
    });
    it('wraps plain-text answer in RagResponse', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult('Plain text answer'));
      const result = await client.rag({ query: 'q', projectIds: [] });
      expect(result.answer).toBe('Plain text answer');
      expect(result.citations).toEqual([]);
    });
    it('throws McpError when no content returned', async () => {
      mock.onPost('/mcp').reply(200, makeRpcResponse({}));
      await expect(client.rag({ query: 'q', projectIds: [] })).rejects.toThrow(McpError);
    });
  });

  describe('uploadDocument()', () => {
    it('returns upload response with id', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify({ id: 'doc_123', message: 'Uploaded', status: 'PENDING' })));
      const result = await client.uploadDocument({ projectId: 'p1', filename: 'test.md', content: 'Hello world' });
      expect(result.id).toBe('doc_123');
      expect(result.status).toBe('PENDING');
    });
    it('converts Buffer content to base64', async () => {
      let capturedBody: any;
      mock.onPost('/mcp').reply((config) => {
        capturedBody = JSON.parse(config.data);
        return [200, makeToolResult(JSON.stringify({ id: 'doc_buf', message: 'ok', status: 'PENDING' }))];
      });
      await client.uploadDocument({ projectId: 'p1', filename: 'buf.txt', content: Buffer.from('hello') });
      expect(capturedBody.params.arguments.content).toBe(Buffer.from('hello').toString('base64'));
    });
    it('parses id from text response', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult('Document uploaded. ID: doc_xyz'));
      const result = await client.uploadDocument({ projectId: 'p1', filename: 'x.txt', content: 'data' });
      expect(result.id).toBe('doc_xyz');
    });
  });

  describe('listDocuments()', () => {
    it('returns document list', async () => {
      const docs = [{ id: 'd1', projectId: 'p1', filename: 'a.pdf', size: 1024, mimeType: 'application/pdf', status: 'INDEXED', createdAt: '' }];
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify(docs)));
      const result = await client.listDocuments('p1');
      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('INDEXED');
    });
    it('returns empty array on missing content', async () => {
      mock.onPost('/mcp').reply(200, makeRpcResponse({}));
      expect(await client.listDocuments('p1')).toEqual([]);
    });
  });

  describe('deleteDocument()', () => {
    it('resolves without error on success', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult('Deleted'));
      await expect(client.deleteDocument('p1', 'd1')).resolves.toBeUndefined();
    });
  });

  describe('getDocument()', () => {
    it('returns matching document', async () => {
      const docs = [
        { id: 'doc_abc', projectId: 'p1', filename: 'found.md', size: 100, mimeType: 'text/markdown', status: 'INDEXED', createdAt: '' },
        { id: 'doc_def', projectId: 'p1', filename: 'other.md', size: 200, mimeType: 'text/markdown', status: 'PENDING', createdAt: '' },
      ];
      mock.onPost('/mcp').reply(200, makeToolResult(JSON.stringify(docs)));
      const doc = await client.getDocument('p1', 'doc_abc');
      expect(doc?.filename).toBe('found.md');
    });
    it('returns null when document not found', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult('[]'));
      expect(await client.getDocument('p1', 'nonexistent')).toBeNull();
    });
  });

  describe('healthCheck()', () => {
    it('returns true when server is reachable', async () => {
      mock.onPost('/mcp').reply(200, makeToolResult('[]'));
      expect(await client.healthCheck()).toBe(true);
    });
    it('returns false when server throws', async () => {
      mock.onPost('/mcp').reply(500, { message: 'Server error' });
      expect(await client.healthCheck()).toBe(false);
    });
  });

  describe('retry logic', () => {
    it('retries on transient error and succeeds', async () => {
      const retryClient = new TestClient({ serverUrl: BASE_URL, pat: PAT, maxRetries: 2, retryDelay: 10 });
      const retryMock = new MockAdapter(retryClient.getHttp());
      let callCount = 0;
      retryMock.onPost('/mcp').reply(() => {
        callCount++;
        return callCount < 2 ? [500, { message: 'transient' }] : [200, makeToolResult('[]')];
      });
      expect(await retryClient.listProjects()).toEqual([]);
      expect(callCount).toBe(2);
      retryMock.restore();
    });
    it('does NOT retry on 401 AuthenticationError', async () => {
      const retryClient = new TestClient({ serverUrl: BASE_URL, pat: PAT, maxRetries: 3, retryDelay: 10 });
      const retryMock = new MockAdapter(retryClient.getHttp());
      let callCount = 0;
      retryMock.onPost('/mcp').reply(() => { callCount++; return [401, { message: 'Invalid' }]; });
      await expect(retryClient.listProjects()).rejects.toThrow(AuthenticationError);
      expect(callCount).toBe(1);
      retryMock.restore();
    });
  });
});
