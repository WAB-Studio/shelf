import { pgSchema } from "drizzle-orm/pg-core";

// Every table Cerebro owns, beside `finances`, `reading`, `goals` and `timelog` in the same database.
export const cerebroSchema = pgSchema("cerebro");
