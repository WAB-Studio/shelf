import { pgSchema } from "drizzle-orm/pg-core";

// Every table Nodex owns, beside the other apps' schemas in the same database.
export const nodex = pgSchema("nodex");
