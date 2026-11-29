import { pgSchema } from "drizzle-orm/pg-core";

// Every table Cerebro owns, beside the other apps' schemas in the same database.
export const cerebro = pgSchema("cerebro");
