import { mcpCommandsTable } from "@repo/mcp-commands/table";

import { nodex } from "./_schema";

// RC-97: the MCP commands Nodex already answered, so a retry answers the first call.
export const mcpCommands = mcpCommandsTable(nodex);
