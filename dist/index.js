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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.streamRag = exports.PatronusMcpClient = void 0;
/**
 * @patronus/mcp-client
 * MCP Client SDK for the Patronus Knowledge Gateway.
 *
 * @example
 * ```typescript
 * import { PatronusMcpClient } from '@patronus/mcp-client';
 *
 * const client = new PatronusMcpClient({
 *   serverUrl: 'http://localhost:3000',
 *   pat: 'patronus_pat_xxxx',
 * });
 *
 * const projects = await client.listProjects();
 * ```
 */
var client_1 = require("./client");
Object.defineProperty(exports, "PatronusMcpClient", { enumerable: true, get: function () { return client_1.PatronusMcpClient; } });
var stream_1 = require("./stream");
Object.defineProperty(exports, "streamRag", { enumerable: true, get: function () { return stream_1.streamRag; } });
__exportStar(require("./types"), exports);
__exportStar(require("./errors"), exports);
//# sourceMappingURL=index.js.map