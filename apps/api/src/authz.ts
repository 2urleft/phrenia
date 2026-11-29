import type { Role } from "@phrenia/shared";

export type Action = "project:read" | "project:create" | "project:update" | "project:archive";

const ALLOWED: Record<Action, readonly Role[]> = {
  "project:read": ["owner", "editor", "viewer"],
  "project:create": ["owner"],
  "project:update": ["owner", "editor"],
  "project:archive": ["owner"],
};

/** The one place that decides who may do what. Routes never compare roles themselves. */
export function can(role: Role | null | undefined, action: Action): boolean {
  return !!role && ALLOWED[action].includes(role);
}
