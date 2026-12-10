import { sql } from "drizzle-orm";
import { pgPolicy, primaryKey, text, timestamp, uuid, type PgSchema } from "drizzle-orm/pg-core";
import { authenticatedRole, authUid, authUsers } from "drizzle-orm/supabase";

/**
 * The commands an app's MCP already answered, one row per person and command id. The primary key is what makes a
 * repeat, concurrent or late, answer the first call instead of writing again. Each app keeps its own table in its
 * own schema; the migration that creates it adds the grants (drizzle-kit diffs none).
 */
export function mcpCommandsTable(schema: PgSchema) {
  return schema.table(
    "mcp_commands",
    {
      userId: uuid()
        .notNull()
        .default(sql`auth.uid()`)
        .references(() => authUsers.id, { onDelete: "cascade" }),
      commandId: uuid().notNull(),
      tool: text().notNull(),
      // The first call's answer as it was sent, so a repeat answers the same bytes. Null only inside the call's own transaction.
      result: text(),
      createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
      primaryKey({ name: "mcp_commands_pkey", columns: [t.userId, t.commandId] }),
      pgPolicy("mcp_commands_select_self", { for: "select", to: authenticatedRole, using: sql`${authUid} = ${t.userId}` }),
      pgPolicy("mcp_commands_insert_self", { for: "insert", to: authenticatedRole, withCheck: sql`${authUid} = ${t.userId}` }),
      pgPolicy("mcp_commands_update_self", { for: "update", to: authenticatedRole, using: sql`${authUid} = ${t.userId}`, withCheck: sql`${authUid} = ${t.userId}` }),
      pgPolicy("mcp_commands_delete_self", { for: "delete", to: authenticatedRole, using: sql`${authUid} = ${t.userId}` }),
    ],
  );
}
