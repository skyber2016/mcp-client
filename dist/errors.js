"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaxRetriesExceededError = exports.NetworkError = exports.McpError = exports.RateLimitError = exports.NotFoundError = exports.PermissionError = exports.AuthenticationError = exports.PatronusError = void 0;
/**
 * Base error class for all Patronus SDK errors.
 * Includes HTTP status code and an optional original error for debugging.
 */
class PatronusError extends Error {
    constructor(message, code, statusCode, originalError) {
        super(message);
        this.code = code;
        this.statusCode = statusCode;
        this.originalError = originalError;
        this.name = 'PatronusError';
        // Maintain proper stack trace in V8
        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, this.constructor);
        }
    }
}
exports.PatronusError = PatronusError;
/**
 * Thrown when the PAT token is invalid, expired, or missing.
 * HTTP 401
 */
class AuthenticationError extends PatronusError {
    constructor(message = 'Invalid or expired PAT token') {
        super(message, 'AUTH_ERROR', 401);
        this.name = 'AuthenticationError';
    }
}
exports.AuthenticationError = AuthenticationError;
/**
 * Thrown when the token does not have permission for the requested operation.
 * HTTP 403
 */
class PermissionError extends PatronusError {
    constructor(message = 'Insufficient permissions') {
        super(message, 'PERMISSION_ERROR', 403);
        this.name = 'PermissionError';
    }
}
exports.PermissionError = PermissionError;
/**
 * Thrown when the requested resource does not exist.
 * HTTP 404
 */
class NotFoundError extends PatronusError {
    constructor(resource, id) {
        super(id ? `${resource} '${id}' not found` : `${resource} not found`, 'NOT_FOUND', 404);
        this.name = 'NotFoundError';
    }
}
exports.NotFoundError = NotFoundError;
/**
 * Thrown when the server rate-limits the request.
 * HTTP 429
 */
class RateLimitError extends PatronusError {
    constructor(message = 'Rate limit exceeded. Please slow down and try again.') {
        super(message, 'RATE_LIMIT_ERROR', 429);
        this.name = 'RateLimitError';
    }
}
exports.RateLimitError = RateLimitError;
/**
 * Thrown when the MCP layer returns a JSON-RPC error object.
 */
class McpError extends PatronusError {
    constructor(message, mcpCode) {
        super(message, 'MCP_ERROR');
        this.mcpCode = mcpCode;
        this.name = 'McpError';
    }
}
exports.McpError = McpError;
/**
 * Thrown when a network/timeout error occurs that is not retried successfully.
 */
class NetworkError extends PatronusError {
    constructor(message = 'Network error or server unreachable', originalError) {
        super(message, 'NETWORK_ERROR', undefined, originalError);
        this.name = 'NetworkError';
    }
}
exports.NetworkError = NetworkError;
/**
 * Thrown when all retry attempts have been exhausted.
 */
class MaxRetriesExceededError extends PatronusError {
    constructor(attempts, originalError) {
        super(`Failed after ${attempts} retry attempt(s)`, 'MAX_RETRIES_EXCEEDED', undefined, originalError);
        this.name = 'MaxRetriesExceededError';
    }
}
exports.MaxRetriesExceededError = MaxRetriesExceededError;
//# sourceMappingURL=errors.js.map