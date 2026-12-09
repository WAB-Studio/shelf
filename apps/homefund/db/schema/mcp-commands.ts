import { mcpCommandsTable } from "@repo/mcp-commands/table";

import { finances } from "./_schema";

// RF-366: the MCP commands HomeFund already answered, so a retry answers the first call.
export const mcpCommands = mcpCommandsTable(finances);
