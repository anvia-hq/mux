import { describe, expect, test } from "bun:test";
import { createSkillsSourceExecutor } from "./modules/skills/executor";
import type { ToolSourceRecord } from "./modules/sources/types";
import { createTestHarness } from "./testing/test-app";

const skillMd = `---\nname: pdf-tools\ndescription: Handle PDFs\n---\n\n# PDF tools\n`;

const uploadBody = {
  files: [
    { path: "SKILL.md", content: skillMd },
    { path: "references/guide.md", content: "guide text" },
    { path: "scripts/run.py", content: "print('hi')" },
  ],
};

const setup = async (manageEnabled: boolean) => {
  const harness = createTestHarness();
  const admin = harness.seedUser({
    id: "admin-skills",
    email: "admin@mux.dev",
    name: "Admin",
    role: "admin",
  });
  const member = harness.seedUser({
    id: "member-skills",
    email: "member@mux.dev",
    name: "Member",
    role: "member",
  });
  const created = await harness.request("/v1/sources/skills", {
    method: "POST",
    userId: admin.id,
    body: { slug: "skills", name: "Skills", manageEnabled },
  });
  const { source, syncedToolsCount } = (await created.json()) as {
    source: { id: string };
    syncedToolsCount: number;
  };

  return {
    harness,
    admin,
    member,
    sourceId: source.id,
    createStatus: created.status,
    syncedToolsCount,
  };
};

const callTool = async (
  context: Awaited<ReturnType<typeof setup>>,
  toolName: string,
  args: Record<string, unknown>,
) => {
  const tools = (await (
    await context.harness.request("/v1/tools", { userId: context.admin.id })
  ).json()) as { tools: Array<{ id: string; name: string }> };
  const tool = tools.tools.find((candidate) => candidate.name === toolName);

  if (!tool) {
    throw new Error(`tool ${toolName} not registered`);
  }

  const response = await context.harness.request(`/v1/tools/${tool.id}/execute`, {
    method: "POST",
    userId: context.admin.id,
    body: { arguments: args },
  });

  return { status: response.status, json: (await response.json()) as Record<string, unknown> };
};

describe("skills source", () => {
  test("registers only the read tools unless manage tools are enabled", async () => {
    const readOnly = await setup(false);
    const managed = await setup(true);

    expect(readOnly.createStatus).toBe(201);
    expect(readOnly.syncedToolsCount).toBe(4);
    expect(managed.syncedToolsCount).toBe(11);
  });

  test("REST endpoints require an admin", async () => {
    const context = await setup(false);
    const path = `/v1/sources/${context.sourceId}/skills`;

    expect((await context.harness.request(path)).status).toBe(401);
    expect((await context.harness.request(path, { userId: context.member.id })).status).toBe(403);
    expect(
      (
        await context.harness.request("/v1/sources/skills", {
          method: "POST",
          userId: context.member.id,
          body: { slug: "x", name: "X" },
        })
      ).status,
    ).toBe(403);
  });

  test("uploads, lists and reads a skill through the MCP tools", async () => {
    const context = await setup(false);
    const path = `/v1/sources/${context.sourceId}/skills`;
    const upload = await context.harness.request(path, {
      method: "POST",
      userId: context.admin.id,
      body: uploadBody,
    });

    expect(upload.status).toBe(201);

    const listed = await callTool(context, "list_skills", {});
    const read = await callTool(context, "read_skill", { name: "pdf-tools" });
    const file = await callTool(context, "read_skill_file", {
      name: "pdf-tools",
      path: "scripts/run.py",
    });
    const bundle = await callTool(context, "get_skill_bundle", {
      name: "pdf-tools",
      include: ["scripts"],
    });

    expect(JSON.stringify(listed.json)).toContain("pdf-tools");
    expect(JSON.stringify(read.json)).toContain("# PDF tools");
    expect(JSON.stringify(file.json)).toContain("print('hi')");
    expect(JSON.stringify(bundle.json)).toContain("scripts/run.py");
    expect(JSON.stringify(bundle.json)).not.toContain("references/guide.md");
  });

  test("toggling a skill off hides it from the MCP tools but not from admins", async () => {
    const context = await setup(false);
    const path = `/v1/sources/${context.sourceId}/skills`;

    await context.harness.request(path, {
      method: "POST",
      userId: context.admin.id,
      body: uploadBody,
    });

    const off = await context.harness.request(`${path}/pdf-tools`, {
      method: "PATCH",
      userId: context.admin.id,
      body: { enabled: false },
    });
    const listed = await callTool(context, "list_skills", {});
    const adminView = (await (
      await context.harness.request(path, { userId: context.admin.id })
    ).json()) as { skills: Array<{ enabled: boolean }> };

    expect(off.status).toBe(200);
    expect(JSON.stringify(listed.json)).not.toContain("pdf-tools");
    expect(adminView.skills[0].enabled).toBe(false);
  });

  test("versions, rollback and conflicts work over REST", async () => {
    const context = await setup(false);
    const path = `/v1/sources/${context.sourceId}/skills`;
    const admin = context.admin.id;

    await context.harness.request(path, { method: "POST", userId: admin, body: uploadBody });

    const put = await context.harness.request(`${path}/pdf-tools/files`, {
      method: "PUT",
      userId: admin,
      body: { path: "references/guide.md", content: "changed", expectedVersion: 1 },
    });
    const stale = await context.harness.request(`${path}/pdf-tools/files`, {
      method: "PUT",
      userId: admin,
      body: { path: "references/guide.md", content: "again", expectedVersion: 1 },
    });
    const rollback = await context.harness.request(`${path}/pdf-tools/rollback`, {
      method: "POST",
      userId: admin,
      body: { version: 1 },
    });
    const versions = (await (
      await context.harness.request(`${path}/pdf-tools/versions`, { userId: admin })
    ).json()) as { versions: Array<{ seq: number; current: boolean }> };

    expect(put.status).toBe(200);
    expect(stale.status).toBe(409);
    expect(rollback.status).toBe(200);
    expect(versions.versions.map((version) => version.seq)).toEqual([3, 2, 1]);
    expect(versions.versions[0].current).toBe(true);
  });

  test("manage tools write through MCP and enabling manage later registers them", async () => {
    const context = await setup(false);
    const path = `/v1/sources/${context.sourceId}/skills`;

    await context.harness.request(path, {
      method: "POST",
      userId: context.admin.id,
      body: uploadBody,
    });

    await expect(callTool(context, "put_skill_file", {})).rejects.toThrow("not registered");

    const enabled = await context.harness.request(`/v1/sources/${context.sourceId}`, {
      method: "PATCH",
      userId: context.admin.id,
      body: { manageEnabled: true },
    });
    const put = await callTool(context, "put_skill_file", {
      name: "pdf-tools",
      path: "references/extra.md",
      content: "extra SENTINEL-9f3a",
      expected_version: 1,
    });
    const file = await callTool(context, "read_skill_file", {
      name: "pdf-tools",
      path: "references/extra.md",
    });

    expect(enabled.status).toBe(200);
    expect(put.status).toBe(200);
    expect(JSON.stringify(file.json)).toContain("extra");

    const audit = await context.harness.request("/v1/executions", { userId: context.admin.id });
    const auditText = await audit.text();

    expect(auditText).toContain("references/extra.md");
    expect(auditText).not.toContain("SENTINEL-9f3a");
    expect(auditText).toContain("[redacted]");
  });

  test("domain errors come back to the agent as readable tool errors", async () => {
    const context = await setup(true);
    const path = `/v1/sources/${context.sourceId}/skills`;

    await context.harness.request(path, {
      method: "POST",
      userId: context.admin.id,
      body: uploadBody,
    });
    await callTool(context, "put_skill_file", {
      name: "pdf-tools",
      path: "references/a.md",
      content: "a",
    });

    const stale = await callTool(context, "put_skill_file", {
      name: "pdf-tools",
      path: "references/b.md",
      content: "b",
      expected_version: 1,
    });
    const invalid = await callTool(context, "delete_skill_file", {
      name: "pdf-tools",
      path: "SKILL.md",
    });
    const missing = await callTool(context, "read_skill", { name: "nope" });

    expect(JSON.stringify(stale.json)).toContain("is at version 2, not 1");
    expect(JSON.stringify(invalid.json)).toContain("cannot be deleted");
    expect(JSON.stringify(missing.json)).toContain("not found");
  });

  test("delete_skill needs confirm and the executor refuses manage tools when they are off", async () => {
    const context = await setup(true);
    const path = `/v1/sources/${context.sourceId}/skills`;

    await context.harness.request(path, {
      method: "POST",
      userId: context.admin.id,
      body: uploadBody,
    });

    const unconfirmed = await callTool(context, "delete_skill", { name: "pdf-tools" });
    const stillThere = await callTool(context, "list_skills", {});

    expect(unconfirmed.status).not.toBe(200);
    expect(JSON.stringify(stillThere.json)).toContain("pdf-tools");

    const executor = createSkillsSourceExecutor({ skillsService: context.harness.skillsService });
    const source: ToolSourceRecord = {
      id: context.sourceId,
      slug: "skills",
      name: "Skills",
      description: null,
      kind: "skills",
      status: "active",
      config: { kind: "skills", manageEnabled: false, maxVersions: 3 },
      encryptedSecrets: null,
      lastSyncedAt: null,
      lastError: null,
      createdById: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await expect(
      executor.execute({
        source,
        toolName: "delete_skill",
        args: { name: "pdf-tools", confirm: true },
      }),
    ).rejects.toThrow("not available");
  });
});
