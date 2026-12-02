export interface SecretDraft {
  value: string;
  override: boolean;
  saveShared: boolean;
}

export interface SecretPlan {
  own: Record<string, string>;
  shared: Record<string, string>;
}

export const DEFAULT_SECRET_DRAFT: SecretDraft = { value: "", override: false, saveShared: true };

export const planSecrets = (
  names: string[],
  sharedNames: ReadonlySet<string>,
  drafts: Record<string, SecretDraft>,
): SecretPlan => {
  const plan: SecretPlan = { own: {}, shared: {} };

  for (const name of names) {
    const draft = drafts[name] ?? DEFAULT_SECRET_DRAFT;
    const isShared = sharedNames.has(name);

    if (isShared && !draft.override) {
      continue;
    }

    const value = draft.value.trim();

    if (value.length === 0) {
      throw new Error(`${name} is required.`);
    }

    if (!isShared && draft.saveShared) {
      plan.shared[name] = value;
    } else {
      plan.own[name] = value;
    }
  }

  return plan;
};

export const mergeSecretDraft = (
  drafts: Record<string, SecretDraft>,
  name: string,
  patch: Partial<SecretDraft>,
): Record<string, SecretDraft> => {
  const next: Record<string, SecretDraft> = { ...drafts };

  next[name] = Object.assign({}, drafts[name] ?? DEFAULT_SECRET_DRAFT, patch);

  return next;
};
