import { describe, expect, test } from "bun:test";
import { planSecrets, type SecretDraft } from "./secret-drafts";

const draft = (patch: Partial<SecretDraft>): SecretDraft => ({
  value: "",
  override: false,
  saveShared: true,
  ...patch,
});

describe("planSecrets", () => {
  test("sends nothing for secrets already shared", () => {
    expect(planSecrets(["API_KEY"], new Set(["API_KEY"]), {})).toEqual({ own: {}, shared: {} });
  });

  test("saves a new secret as shared by default", () => {
    expect(planSecrets(["API_KEY"], new Set(), { API_KEY: draft({ value: " abc " }) })).toEqual({
      own: {},
      shared: { API_KEY: "abc" },
    });
  });

  test("keeps a new secret on the source when sharing is switched off", () => {
    expect(
      planSecrets(["API_KEY"], new Set(), { API_KEY: draft({ value: "abc", saveShared: false }) }),
    ).toEqual({ own: { API_KEY: "abc" }, shared: {} });
  });

  test("an override of a shared secret stays on the source and never changes the shared value", () => {
    expect(
      planSecrets(["API_KEY"], new Set(["API_KEY"]), {
        API_KEY: draft({ value: "mine", override: true }),
      }),
    ).toEqual({ own: { API_KEY: "mine" }, shared: {} });
  });

  test("requires a value for unshared and overridden secrets", () => {
    expect(() => planSecrets(["API_KEY"], new Set(), {})).toThrow("API_KEY is required.");
    expect(() =>
      planSecrets(["API_KEY"], new Set(["API_KEY"]), { API_KEY: draft({ override: true }) }),
    ).toThrow("API_KEY is required.");
  });
});
