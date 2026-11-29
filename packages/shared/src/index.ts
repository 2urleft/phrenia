import { z } from "zod";

export const Role = z.enum(["owner", "editor", "viewer"]);
export type Role = z.infer<typeof Role>;

export const TaskStatus = z.enum(["backlog", "planned", "in_progress", "review", "done"]);
export type TaskStatus = z.infer<typeof TaskStatus>;

/** Plan fields live in versioned plan data (per branch). Status and evidence do not. */
export const PlanFields = z.object({
  deadline: z.string().nullable().default(null), // ISO date or date-time
  isDateOnly: z.boolean().default(true),
  windowStart: z.string().nullable().default(null),
  windowEnd: z.string().nullable().default(null),
  plannedMinutes: z.number().int().nonnegative().nullable().default(null),
  storyPoints: z.number().int().nullable().default(null),
  priority: z.enum(["p1", "p2", "p3"]).nullable().default(null),
  priorityLocked: z.boolean().default(false),
  assigneeId: z.string().nullable().default(null),
  dependsOn: z.array(z.string()).default([]),
  inPlan: z.boolean().default(true),
});
export type PlanFields = z.infer<typeof PlanFields>;

/** What the user lets AI see. AI is OFF by default and every field is off until turned on. */
export const AiPermissions = z.object({
  enabled: z.boolean().default(false),
  taskText: z.boolean().default(false),
  deadlinesAndEstimates: z.boolean().default(false),
  subtasksAndProgress: z.boolean().default(false),
  pomodoroHistory: z.boolean().default(false),
  canvasGrades: z.boolean().default(false),
  calendarBusy: z.boolean().default(false),
});
export type AiPermissions = z.infer<typeof AiPermissions>;
export const defaultAiPermissions = (): AiPermissions => AiPermissions.parse({});

export const AiProviderKind = z.enum(["local-ollama", "openai-compatible", "gemini"]);
export type AiProviderKind = z.infer<typeof AiProviderKind>;

/** Navigation tabs, in the order used by the mockup. */
export const NAV_TABS = [
  "timeline", "kanban", "backlog", "sprints", "pomodoro",
  "activity", "integrations", "members", "settings",
] as const;
export type NavTab = (typeof NAV_TABS)[number];

// ---------- Step 1: accounts, projects ----------
export const ProjectStatus = z.enum(["active", "archived"]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

export const SignUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(128),
});
export type SignUpInput = z.infer<typeof SignUpInput>;

export const CreateProject = z.object({
  name: z.string().trim().min(1, "Give the project a name").max(80, "Use 80 characters or fewer"),
  description: z.string().trim().max(500, "Use 500 characters or fewer").default(""),
});
export type CreateProject = z.infer<typeof CreateProject>;

export const UpdateProject = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    status: ProjectStatus.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateProject = z.infer<typeof UpdateProject>;

export const ProjectDto = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  description: z.string(),
  status: ProjectStatus,
  role: Role,
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProjectDto = z.infer<typeof ProjectDto>;

export const MeDto = z.object({ user: z.object({ id: z.string(), name: z.string(), email: z.string() }) });
export type MeDto = z.infer<typeof MeDto>;

export const ConfigDto = z.object({ googleEnabled: z.boolean() });
export type ConfigDto = z.infer<typeof ConfigDto>;

export const ProblemDto = z.object({ title: z.string(), status: z.number(), detail: z.string().optional() });
export type ProblemDto = z.infer<typeof ProblemDto>;
