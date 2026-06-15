/**
 * Base error class for all Patronus SDK errors.
 * Includes HTTP status code and an optional original error for debugging.
 */
export class PatronusError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly statusCode?: number,
    public readonly originalError?: unknown,
  ) {
    super(message);
    this.name = 'PatronusError';
    // Maintain proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * Thrown when the PAT token is invalid, expired, or missing.
 * HTTP 401
 */
export class AuthenticationError extends PatronusError {
  constructor(message: string = 'Invalid or expired PAT token') {
    super(message, 'AUTH_ERROR', 401);
    this.name = 'AuthenticationError';
  }
}

/**
 * Thrown when the token does not have permission for the requested operation.
 * HTTP 403
 */
export class PermissionError extends PatronusError {
  constructor(message: string = 'Insufficient permissions') {
    super(message, 'PERMISSION_ERROR', 403);
    this.name = 'PermissionError';
  }
}

/**
 * Thrown when the requested resource does not exist.
 * HTTP 404
 */
export class NotFoundError extends PatronusError {
  constructor(resource: string, id?: string) {
    super(
      id ? `${resource} '${id}' not found` : `${resource} not found`,
      'NOT_FOUND',
      404,
    );
    this.name = 'NotFoundError';
  }
}

/**
 * Thrown when the server rate-limits the request.
 * HTTP 429
 */
export class RateLimitError extends PatronusError {
  constructor(
    message: string = 'Rate limit exceeded. Please slow down and try again.',
  ) {
    super(message, 'RATE_LIMIT_ERROR', 429);
    this.name = 'RateLimitError';
  }
}

/**
 * Thrown when the MCP layer returns a JSON-RPC error object.
 */
export class McpError extends PatronusError {
  constructor(
    message: string,
    public readonly mcpCode?: number,
  ) {
    super(message, 'MCP_ERROR');
    this.name = 'McpError';
  }
}

/**
 * Thrown when a network/timeout error occurs that is not retried successfully.
 */
export class NetworkError extends PatronusError {
  constructor(message: string = 'Network error or server unreachable', originalError?: unknown) {
    super(message, 'NETWORK_ERROR', undefined, originalError);
    this.name = 'NetworkError';
  }
}

/**
 * Thrown when all retry attempts have been exhausted.
 */
export class MaxRetriesExceededError extends PatronusError {
  constructor(attempts: number, originalError?: unknown) {
    super(
      `Failed after ${attempts} retry attempt(s)`,
      'MAX_RETRIES_EXCEEDED',
      undefined,
      originalError,
    );
    this.name = 'MaxRetriesExceededError';
  }
}
