import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("user"),
  status: text("status").notNull().default("active"),
  totpSecretEnc: text("totp_secret_enc").notNull().default(""),
  totpEnabled: integer("totp_enabled").notNull().default(0),
  recoveryCodesJson: text("recovery_codes_json").notNull().default("[]"),
  inviteTokenHash: text("invite_token_hash").notNull().default(""),
  inviteExpiresAt: text("invite_expires_at").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const apiTokens = sqliteTable("api_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  prefix: text("prefix").notNull(),
  lastUsedAt: text("last_used_at"),
  createdAt: text("created_at").notNull(),
});

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  platform: text("platform").notNull().default(""),
  projectType: text("project_type").notNull().default(""),
  objective: text("objective").notNull().default(""),
  authoritativeCapsuleId: text("authoritative_capsule_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const capsules = sqliteTable("capsules", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  capsuleCode: text("capsule_code").notNull(),
  version: text("version").notNull().default("0.1.0"),
  capsuleVersion: text("capsule_version").notNull().default("1.0"),
  sourceAi: text("source_ai").notNull().default("ChatGPT"),
  status: text("status").notNull().default("in_progress"),
  captureMethod: text("capture_method").notNull().default("manual"),
  parentCapsuleId: text("parent_capsule_id"),
  isAuthoritative: integer("is_authoritative", { mode: "boolean" })
    .notNull()
    .default(true),
  contentJson: text("content_json").notNull(),
  markdown: text("markdown").notNull(),
  healthScore: integer("health_score").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const continuationLogs = sqliteTable("continuation_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  capsuleId: text("capsule_id")
    .notNull()
    .references(() => capsules.id, { onDelete: "cascade" }),
  fromAi: text("from_ai").notNull(),
  toAi: text("to_ai").notNull().default(""),
  eventType: text("event_type").notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const skills = sqliteTable("skills", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  category: text("category").notNull().default("software-development"),
  version: text("version").notNull().default("1.0.0"),
  compatibility: text("compatibility").notNull().default("prompt"),
  invocationMode: text("invocation_mode").notNull().default("user"),
  enabled: integer("enabled").notNull().default(1),
  instructions: text("instructions").notNull(),
  sourceUrl: text("source_url").notNull().default(""),
  securityFindingsJson: text("security_findings_json").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const usageEvents = sqliteTable("usage_events", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  model: text("model").notNull().default("unknown"),
  messageCount: integer("message_count").notNull().default(0),
  estimatedTokens: integer("estimated_tokens").notNull().default(0),
  contextWindowLimit: integer("context_window_limit").notNull().default(128000),
  measurementType: text("measurement_type").notNull().default("estimated"),
  limitReached: integer("limit_reached").notNull().default(0),
  resetAt: text("reset_at").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  resourceType: text("resource_type").notNull(),
  resourceId: text("resource_id").notNull().default(""),
  details: text("details").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const workflows = sqliteTable("workflows", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  stepsJson: text("steps_json").notNull().default("[]"),
  enabled: integer("enabled").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const databaseConnections = sqliteTable("database_connections", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  hostPreview: text("host_preview").notNull().default(""),
  encryptedUri: text("encrypted_uri").notNull().default(""),
  assignedResources: text("assigned_resources").notNull().default("capsules"),
  status: text("status").notNull().default("configured"),
  createdAt: text("created_at").notNull(),
});

export const workflowRuns = sqliteTable("workflow_runs", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  workflowId: text("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("completed"),
  stepResultsJson: text("step_results_json").notNull().default("[]"),
  startedAt: text("started_at").notNull(),
  completedAt: text("completed_at").notNull().default(""),
});
