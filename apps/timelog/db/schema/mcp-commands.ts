import { mcpCommandsTable } from "@repo/mcp-commands/table";

import { timeSchema } from "./_schema";

// RT-37: the MCP commands TimeLog already answered, so a retry answers the first call.
export const mcpCommands = mcpCommandsTable(timeSchema);
