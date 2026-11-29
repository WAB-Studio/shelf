import type { ToolAnnotations } from "@modelcontextprotocol/server";

// What a client's permission prompt reads before it lets Claude call a tool (RC-25). A tool takes one of these
// three and sets no hint by hand, so its weight is decided where the class is.
// `destructiveHint` follows the MCP spec: an update that overwrites is destructive, one that only adds is not.

/** Reads, writes nothing. */
export const READ: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
/** Adds to what is stored; a repeat adds again. */
export const ADD: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
/** Overwrites what is stored: the same call again leaves the same state. */
export const OVERWRITE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
