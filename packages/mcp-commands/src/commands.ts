import type { CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server";
import { sql, type SQL } from "drizzle-orm";

/** Where a caller puts its command id: the request's `_meta`, so no tool's arguments change. */
const COMMAND_ID = "nexus/commandId";

/** How long a command's answer is kept at least; the person's next command prunes the older ones. */
const KEPT_DAYS = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Exec = (statement: SQL) => Promise<ArrayLike<Record<string, unknown>>>;

export type Refusal = "badCommandId" | "otherTool" | "failed";

type Stored = { tool: string; result: string };

/**
 * Claims `commandId` for the caller (`auth.uid()`) in `<schema>.mcp_commands`, or answers what its first call
 * stored. A second claim of an id still in flight waits on the primary key until the first commits or rolls back,
 * then reads in a statement of its own: a new snapshot, so it sees the row the first one committed. The caller's
 * commands past `KEPT_DAYS` are pruned by the same statement.
 */
export async function claimCommand(exec: Exec, schema: string, commandId: string, tool: string): Promise<Stored | null> {
  const table = sql`${sql.identifier(schema)}.mcp_commands`;
  const claimed = await exec(sql`
    with pruned as (
      delete from ${table}
      where user_id = auth.uid() and command_id <> ${commandId}::uuid and created_at < now() - make_interval(days => ${KEPT_DAYS})
    )
    insert into ${table} (command_id, tool) values (${commandId}::uuid, ${tool})
    on conflict do nothing
    returning command_id`);
  if (claimed.length > 0) return null;
  const [stored] = Array.from(
    await exec(sql`select tool, result from ${table} where user_id = auth.uid() and command_id = ${commandId}::uuid`),
  ) as Stored[];
  if (!stored?.result) throw new Error("a claimed command has no stored answer");
  return stored;
}

export async function saveCommand(exec: Exec, schema: string, commandId: string, result: CallToolResult): Promise<void> {
  await exec(sql`
    update ${sql.identifier(schema)}.mcp_commands set result = ${JSON.stringify(result)}
    where user_id = auth.uid() and command_id = ${commandId}::uuid`);
}

// An answer that says nothing was written: the transaction rolls back, so the same id may be sent again.
class Undone extends Error {
  constructor(readonly result: CallToolResult) {
    super("undone");
  }
}

type Options = {
  schema: string;
  /** Runs `fn` in one transaction as the call's owner, every door of the app joining it (`heldTransactions`). */
  hold: (ctx: ServerContext, fn: (exec: Exec) => Promise<CallToolResult>) => Promise<CallToolResult>;
  refuse: (why: Refusal) => CallToolResult;
  /** An error answer that still wrote (Nodex's answer over its size limit): kept instead of rolled back. */
  wrote?: (result: CallToolResult) => boolean;
};

type Handler = (...args: unknown[]) => CallToolResult | Promise<CallToolResult>;

/**
 * Makes every tool that writes answer a command id once: the first call writes and stores its answer in the
 * same transaction, and any later call with the id, the same person's, answers that without running. A call
 * with no id runs as it always did. Read tools ignore the id. Call before registering the tools.
 */
export function answerCommandsOnce(server: McpServer, options: Options): void {
  const register = server.registerTool.bind(server) as (name: string, config: unknown, handler: Handler) => unknown;
  (server as { registerTool: unknown }).registerTool = (name: string, config: { annotations?: { readOnlyHint?: boolean } }, handler: Handler) => {
    if (config.annotations?.readOnlyHint === true) return register(name, config, handler);
    return register(name, config, (...args: unknown[]) => once(name, args.at(-1) as ServerContext, () => Promise.resolve(handler(...args)), options));
  };
}

async function once(tool: string, ctx: ServerContext, call: () => Promise<CallToolResult>, options: Options): Promise<CallToolResult> {
  const commandId = ctx.mcpReq._meta?.[COMMAND_ID];
  if (commandId === undefined) return call();
  if (typeof commandId !== "string" || !UUID.test(commandId)) return options.refuse("badCommandId");
  try {
    return await options.hold(ctx, async (exec) => {
      const stored = await claimCommand(exec, options.schema, commandId, tool);
      if (stored) return stored.tool === tool ? (JSON.parse(stored.result) as CallToolResult) : options.refuse("otherTool");
      const result = await call();
      if (result.isError && !options.wrote?.(result)) throw new Undone(result);
      await saveCommand(exec, options.schema, commandId, result);
      return result;
    });
  } catch (error) {
    if (error instanceof Undone) return error.result;
    console.error("mcp command failed:", tool, error instanceof Error ? error.name : "unknown");
    return options.refuse("failed");
  }
}
