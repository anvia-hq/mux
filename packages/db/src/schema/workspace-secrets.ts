import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { users } from "./users";

export const workspaceSecrets = pgTable("workspace_secrets", {
  name: text("name").primaryKey(),
  encryptedValue: text("encrypted_value").notNull(),
  createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
  updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
