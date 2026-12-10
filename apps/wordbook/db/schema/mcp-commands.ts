import { mcpCommandsTable } from "@repo/mcp-commands/table";

import { reading } from "./_schema";

// RL-100: the MCP commands WordBook already answered, so a retry answers the first call.
export const mcpCommands = mcpCommandsTable(reading);
