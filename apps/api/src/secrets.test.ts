import { describe, expect, test } from "bun:test";
import { createTestHarness } from "./testing/test-app";

const seed = (harness: ReturnType<typeof createTestHarness>, role: "admin" | "member") => {
  const id = `${role}-user`;

  return harness.seedUser({ id, email: `${role}@example.com`, name: role, role });
};

const greeterUpload = (name: string, secrets?: Record<string, string>) => ({
  manifest: {
    name,
    version: "1.0.0",
    entry: "./index.ts",
    secrets: ["GREETING_PREFIX"],
    timeoutMs: 5000,
    tools: [
      {
        name: "greet",
        description: "Greet with the configured prefix",
        handler: "greetUser",
        readOnly: true,
        inputSchema: { type: "object", properties: {} },
      },
    ],
  },
  files: [
    {
      path: "index.ts",
      content:
        'export const greetUser = (_args, ctx) => ({ prefix: ctx.env.GREETING_PREFIX ?? "none" });',
    },
  ],
  secrets,
});

const runGreet = async (
  harness: ReturnType<typeof createTestHarness>,
  adminId: string,
  slug: string,
) => {
  const tools = (await (await harness.request("/v1/tools", { userId: adminId })).json())
    .tools as Array<{ id: string; slug: string }>;
  const tool = tools.find((item) => item.slug === `${slug}__greet`);
  const response = await harness.request(`/v1/tools/${tool?.id}/execute`, {
    method: "POST",
    userId: adminId,
    body: { arguments: {} },
  });

  return response.json();
};

describe("shared workspace secrets", () => {
  test("is admin only and never returns values", async () => {
    const harness = createTestHarness();
    const admin = seed(harness, "admin");
    const member = seed(harness, "member");

    expect((await harness.request("/v1/secrets")).status).toBe(401);
    expect((await harness.request("/v1/secrets", { userId: member.id })).status).toBe(403);
    expect(
      (
        await harness.request("/v1/secrets/SHARED_KEY", {
          method: "PUT",
          userId: member.id,
          body: { value: "x" },
        })
      ).status,
    ).toBe(403);

    const put = await harness.request("/v1/secrets/SHARED_KEY", {
      method: "PUT",
      userId: admin.id,
      body: { value: "super-secret-value" },
    });
    const listed = await (await harness.request("/v1/secrets", { userId: admin.id })).json();

    expect(put.status).toBe(200);
    expect(JSON.stringify(await put.clone().json())).not.toContain("super-secret-value");
    expect(JSON.stringify(listed)).not.toContain("super-secret-value");
    expect(listed.secrets.map((secret: { name: string }) => secret.name)).toEqual(["SHARED_KEY"]);
  });

  test("rejects invalid, reserved and empty secrets", async () => {
    const harness = createTestHarness();
    const admin = seed(harness, "admin");
    const put = (name: string, value: string) =>
      harness.request(`/v1/secrets/${name}`, {
        method: "PUT",
        userId: admin.id,
        body: { value },
      });

    expect((await put("lowercase", "v")).status).toBe(422);
    expect((await put("PATH", "v")).status).toBe(422);
    expect((await put("NODE_OPTIONS", "v")).status).toBe(422);
    expect((await put("OK_NAME", "   ")).status).toBe(422);
    expect(
      (await (await harness.request("/v1/secrets", { userId: admin.id })).json()).secrets,
    ).toEqual([]);
  });

  test("stores values encrypted at rest", async () => {
    const harness = createTestHarness();
    const admin = seed(harness, "admin");

    await harness.request("/v1/secrets/SHARED_KEY", {
      method: "PUT",
      userId: admin.id,
      body: { value: "plain-text-marker" },
    });

    expect(await harness.secretsService.resolve(["SHARED_KEY", "UNKNOWN"])).toEqual({
      SHARED_KEY: "plain-text-marker",
    });
    expect(harness.sharedSecretRows.get("SHARED_KEY")?.encryptedValue).not.toContain(
      "plain-text-marker",
    );
  });

  test("plugins use the shared secret, source secrets override it, and rotation applies at once", async () => {
    const harness = createTestHarness();
    const admin = seed(harness, "admin");
    const setShared = (value: string) =>
      harness.request("/v1/secrets/GREETING_PREFIX", {
        method: "PUT",
        userId: admin.id,
        body: { value },
      });

    for (const name of ["plain-one", "plain-two"]) {
      expect(
        (
          await harness.request("/v1/sources/plugins/upload", {
            method: "POST",
            userId: admin.id,
            body: greeterUpload(name),
          })
        ).status,
      ).toBe(201);
    }

    expect(
      (
        await harness.request("/v1/sources/plugins/upload", {
          method: "POST",
          userId: admin.id,
          body: greeterUpload("own-copy", { GREETING_PREFIX: "own" }),
        })
      ).status,
    ).toBe(201);

    expect((await runGreet(harness, admin.id, "plain-one")).result.structuredContent).toEqual({
      prefix: "none",
    });

    await setShared("shared-v1");

    expect((await runGreet(harness, admin.id, "plain-one")).result.structuredContent).toEqual({
      prefix: "shared-v1",
    });
    expect((await runGreet(harness, admin.id, "plain-two")).result.structuredContent).toEqual({
      prefix: "shared-v1",
    });
    expect((await runGreet(harness, admin.id, "own-copy")).result.structuredContent).toEqual({
      prefix: "own",
    });

    await setShared("shared-v2");

    expect((await runGreet(harness, admin.id, "plain-two")).result.structuredContent).toEqual({
      prefix: "shared-v2",
    });

    const listed = (await (await harness.request("/v1/secrets", { userId: admin.id })).json())
      .secrets as Array<{ name: string; usedBy: Array<{ slug: string }> }>;

    expect(listed[0].usedBy.map((usage) => usage.slug).sort()).toEqual([
      "own-copy",
      "plain-one",
      "plain-two",
    ]);

    expect(
      (
        await harness.request("/v1/secrets/GREETING_PREFIX", {
          method: "DELETE",
          userId: admin.id,
        })
      ).status,
    ).toBe(200);
    expect((await runGreet(harness, admin.id, "plain-one")).result.structuredContent).toEqual({
      prefix: "none",
    });
    expect(
      (
        await harness.request("/v1/secrets/GREETING_PREFIX", {
          method: "DELETE",
          userId: admin.id,
        })
      ).status,
    ).toBe(404);
  });
});
