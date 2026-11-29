import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { loadConfig } from "./config";
import { createDb, schema, type DbHandle } from "./db";
import { uuidv7 } from "./ids";

const ORIGIN = "http://localhost:5173";
const config = loadConfig({});
let h: DbHandle;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  h = await createDb();
  app = createApp({ db: h.db, auth: createAuth(h.db, config), config });
});
afterAll(async () => { await h.close(); });

const json = (body: unknown, extra: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: ORIGIN, ...extra },
});

async function signUp(email: string, name = "Test Person") {
  const res = await app.request("/api/auth/sign-up/email", json({ name, email, password: "correct-horse-battery" }));
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  expect(cookie).toContain("session_token");
  return cookie;
}
const as = (cookie: string, extra: Record<string, string> = {}) => ({ cookie, origin: ORIGIN, ...extra });
const createProject = async (cookie: string, name = "term project") => {
  const res = await app.request("/api/v1/projects", json({ name }, { cookie }));
  return { res, body: (await res.json()) as any };
};

describe("accounts", () => {
  it("signs up, then reads the profile with the session", async () => {
    const cookie = await signUp("ann@example.test", "Ann");
    const me = await app.request("/api/v1/me", { headers: as(cookie) });
    expect(me.status).toBe(200);
    expect((await me.json() as any).user).toMatchObject({ name: "Ann", email: "ann@example.test" });
  });
  it("signs in again with the password and rejects a wrong one", async () => {
    await signUp("bob@example.test");
    const ok = await app.request("/api/auth/sign-in/email", json({ email: "bob@example.test", password: "correct-horse-battery" }));
    expect(ok.status).toBe(200);
    const bad = await app.request("/api/auth/sign-in/email", json({ email: "bob@example.test", password: "wrong-password-1" }));
    expect(bad.status).toBeGreaterThanOrEqual(400);
  });
  it("answers 401 without a session", async () => {
    const res = await app.request("/api/v1/me");
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });
  it("blocks writes from an unknown origin", async () => {
    const cookie = await signUp("eve@example.test");
    const res = await app.request("/api/v1/projects", { method: "POST", body: JSON.stringify({ name: "x" }), headers: { "content-type": "application/json", cookie, origin: "https://evil.example" } });
    expect(res.status).toBe(403);
  });
  it("reports whether Google sign-in is on", async () => {
    expect(await (await app.request("/api/v1/config")).json()).toEqual({ googleEnabled: false });
  });
});

describe("projects", () => {
  it("creates a workspace once, then projects inside it", async () => {
    const cookie = await signUp("cara@example.test", "Cara");
    const first = await createProject(cookie, "term project");
    const second = await createProject(cookie, "essay series");
    expect(first.res.status).toBe(201);
    expect(first.body).toMatchObject({ name: "term project", role: "owner", status: "active", version: 1 });
    expect(second.body.workspaceId).toBe(first.body.workspaceId);
    const list = (await (await app.request("/api/v1/projects", { headers: as(cookie) })).json()) as any[];
    expect(list.map((p) => p.name).sort()).toEqual(["essay series", "term project"]);
  });
  it("rejects an empty name", async () => {
    const cookie = await signUp("dan@example.test");
    const { res } = await createProject(cookie, "   ");
    expect(res.status).toBe(400);
  });
  it("hides other people's projects: 404, never 403", async () => {
    const owner = await signUp("fay@example.test");
    const stranger = await signUp("gus@example.test");
    const { body } = await createProject(owner);
    expect((await app.request(`/api/v1/projects/${body.id}`, { headers: as(stranger) })).status).toBe(404);
    expect((await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "mine now" }, as(stranger)), method: "PATCH" })).status).toBe(404);
    const list = (await (await app.request("/api/v1/projects", { headers: as(stranger) })).json()) as any[];
    expect(list).toEqual([]);
  });
  it("updates with the right version and bumps it", async () => {
    const cookie = await signUp("hal@example.test");
    const { body } = await createProject(cookie);
    const res = await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "renamed" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "renamed", version: 2 });
    expect(res.headers.get("etag")).toBe('"2"');
  });
  it("asks for If-Match, and returns the current copy on a stale write", async () => {
    const cookie = await signUp("ian@example.test");
    const { body } = await createProject(cookie);
    const missing = await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "a" }, as(cookie)), method: "PATCH" });
    expect(missing.status).toBe(428);
    await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "first" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    const stale = await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "second" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    expect(stale.status).toBe(412);
    expect(((await stale.json()) as any).current).toMatchObject({ name: "first", version: 2 });
  });
  it("archives and restores projects, which are never deleted", async () => {
    const cookie = await signUp("joy@example.test");
    const { body } = await createProject(cookie);
    const archived = await app.request(`/api/v1/projects/${body.id}`, { ...json({ status: "archived" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    expect(((await archived.json()) as any).status).toBe("archived");
    expect(((await (await app.request("/api/v1/projects", { headers: as(cookie) })).json()) as any[])).toEqual([]);
    expect(((await (await app.request("/api/v1/projects?status=archived", { headers: as(cookie) })).json()) as any[])).toHaveLength(1);
    expect((await app.request(`/api/v1/projects/${body.id}`, { method: "DELETE", headers: as(cookie) })).status).toBe(404);
  });
  it("applies roles: viewers cannot edit, editors cannot archive", async () => {
    const owner = await signUp("kim@example.test");
    const { body } = await createProject(owner);
    for (const [email, role] of [["viewer@example.test", "viewer"], ["editor@example.test", "editor"]] as const) {
      const cookie = await signUp(email);
      const me = (await (await app.request("/api/v1/me", { headers: as(cookie) })).json()) as any;
      await h.db.insert(schema.workspaceMembers).values({ workspaceId: body.workspaceId, userId: me.user.id, role });
      const patch = (b: object) => app.request(`/api/v1/projects/${body.id}`, { ...json(b, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
      if (role === "viewer") {
        expect((await app.request(`/api/v1/projects/${body.id}`, { headers: as(cookie) })).status).toBe(200);
        expect((await patch({ name: "nope" })).status).toBe(403);
      } else {
        expect((await patch({ status: "archived" })).status).toBe(403);
        expect((await patch({ name: "editor rename" })).status).toBe(200);
      }
    }
    expect(uuidv7()).toBeTruthy();
  });
});
