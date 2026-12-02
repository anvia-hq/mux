import type { SkillFileRecord } from "@mux/skills/types";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { skills } from "./skills";
import { users } from "./users";

export const skillVersions = pgTable(
  "skill_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    contentHash: text("content_hash").notNull(),
    files: jsonb("files").$type<SkillFileRecord[]>().notNull(),
    totalBytes: integer("total_bytes").notNull(),
    note: text("note"),
    pinned: boolean("pinned").notNull().default(false),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("skill_versions_skill_id_seq_idx").on(table.skillId, table.seq),
    index("skill_versions_skill_id_hash_idx").on(table.skillId, table.contentHash),
  ],
);
