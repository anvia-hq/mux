export interface SharedSecretUsage {
  id: string;
  slug: string;
  name: string;
}

export interface SharedSecretItem {
  name: string;
  updatedAt: string;
  usedBy: SharedSecretUsage[];
}
