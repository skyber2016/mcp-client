import {
  PatronusError, AuthenticationError, PermissionError, NotFoundError,
  RateLimitError, McpError, NetworkError, MaxRetriesExceededError,
} from '../errors';

describe('Error classes', () => {
  describe('PatronusError', () => {
    it('has correct name', () => expect(new PatronusError('fail').name).toBe('PatronusError'));
    it('stores code, statusCode, originalError', () => {
      const original = new Error('cause');
      const err = new PatronusError('msg', 'CODE', 500, original);
      expect(err.code).toBe('CODE');
      expect(err.statusCode).toBe(500);
      expect(err.originalError).toBe(original);
    });
    it('is instance of Error', () => expect(new PatronusError('x')).toBeInstanceOf(Error));
  });
  describe('AuthenticationError', () => {
    it('has statusCode 401', () => expect(new AuthenticationError().statusCode).toBe(401));
    it('has correct name', () => expect(new AuthenticationError().name).toBe('AuthenticationError'));
    it('uses default message', () => expect(new AuthenticationError().message).toMatch(/invalid|expired/i));
    it('accepts custom message', () => expect(new AuthenticationError('custom').message).toBe('custom'));
  });
  describe('PermissionError', () => {
    it('has statusCode 403', () => expect(new PermissionError().statusCode).toBe(403));
    it('has correct name', () => expect(new PermissionError().name).toBe('PermissionError'));
  });
  describe('NotFoundError', () => {
    it('has statusCode 404', () => expect(new NotFoundError('Project').statusCode).toBe(404));
    it('includes resource in message', () => expect(new NotFoundError('Project', 'proj_1').message).toContain('Project'));
    it('includes id in message', () => expect(new NotFoundError('Document', 'doc_123').message).toContain('doc_123'));
  });
  describe('RateLimitError', () => {
    it('has statusCode 429', () => expect(new RateLimitError().statusCode).toBe(429));
    it('has correct name', () => expect(new RateLimitError().name).toBe('RateLimitError'));
  });
  describe('McpError', () => {
    it('stores mcpCode', () => expect(new McpError('e', -32000).mcpCode).toBe(-32000));
    it('has correct name', () => expect(new McpError('x').name).toBe('McpError'));
    it('is instanceof PatronusError', () => expect(new McpError('x')).toBeInstanceOf(PatronusError));
  });
  describe('NetworkError', () => {
    it('has correct name', () => expect(new NetworkError().name).toBe('NetworkError'));
    it('stores originalError', () => {
      const cause = new Error('ECONNREFUSED');
      expect(new NetworkError('net fail', cause).originalError).toBe(cause);
    });
  });
  describe('MaxRetriesExceededError', () => {
    it('mentions attempt count', () => expect(new MaxRetriesExceededError(3).message).toContain('3'));
    it('has correct name', () => expect(new MaxRetriesExceededError(1).name).toBe('MaxRetriesExceededError'));
  });
  describe('instanceof chain', () => {
    const errors = [
      new AuthenticationError(), new PermissionError(), new NotFoundError('X'),
      new RateLimitError(), new McpError('e'), new NetworkError(), new MaxRetriesExceededError(1),
    ];
    it('all extend PatronusError', () => errors.forEach(e => expect(e).toBeInstanceOf(PatronusError)));
    it('all extend Error', () => errors.forEach(e => expect(e).toBeInstanceOf(Error)));
  });
});
