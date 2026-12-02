export interface RetentionCandidate {
  id: string;
  seq: number;
  pinned: boolean;
}

export const DEFAULT_MAX_SKILL_VERSIONS = 20;

export const selectVersionsToPrune = (
  versions: readonly RetentionCandidate[],
  currentVersionId: string,
  maxVersions: number,
): string[] => {
  if (versions.length <= maxVersions) {
    return [];
  }

  const newestFirst = [...versions].sort((left, right) => right.seq - left.seq);
  const kept = new Set<string>([currentVersionId]);

  for (const version of newestFirst) {
    if (version.pinned || kept.size < maxVersions) {
      kept.add(version.id);
    }
  }

  return newestFirst.flatMap((version) => (kept.has(version.id) ? [] : [version.id]));
};
