/**
 * Base error class for all Patronus SDK errors.
 * Includes HTTP status code and an optional original error for debugging.
 */
export declare class PatronusError extends Error {
    readonly code?: string | undefined;
    readonly statusCode?: number | undefined;
    readonly originalError?: unknown | undefined;
    constructor(message: string, code?: string | undefined, statusCode?: number | undefined, originalError?: unknown | undefined);
}
/**
 * Thrown when the PAT token is invalid, expired, or missing.
 * HTTP 401
 */
export declare class AuthenticationError extends PatronusError {
    constructor(message?: string);
}
/**
 * Thrown when the token does not have permission for the requested operation.
 * HTTP 403
 */
export declare class PermissionError extends PatronusError {
    constructor(message?: string);
}
/**
 * Thrown when the requested resource does not exist.
 * HTTP 404
 */
export declare class NotFoundError extends PatronusError {
    constructor(resource: string, id?: string);
}
/**
 * Thrown when the server rate-limits the request.
 * HTTP 429
 */
export declare class RateLimitError extends PatronusError {
    constructor(message?: string);
}
/**
 * Thrown when the MCP layer returns a JSON-RPC error object.
 */
export declare class McpError extends PatronusError {
    readonly mcpCode?: number | undefined;
    constructor(message: string, mcpCode?: number | undefined);
}
/**
 * Thrown when a network/timeout error occurs that is not retried successfully.
 */
export declare class NetworkError extends PatronusError {
    constructor(message?: string, originalError?: unknown);
}
/**
 * Thrown when all retry attempts have been exhausted.
 */
export declare class MaxRetriesExceededError extends PatronusError {
    constructor(attempts: number, originalError?: unknown);
}
//# sourceMappingURL=errors.d.ts.map