const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const KEY_VALUE_PATTERN = /^([A-Za-z][A-Za-z0-9_-]*):[ \t]*(.*)$/;
const BLOCK_INDICATOR_PATTERN = /^[>|][+-]?$/;
const CONTINUATION_PATTERN = /^[ \t]+\S/;

export interface ParsedSkillDocument {
  fields: Record<string, string>;
  body: string;
}

const unquote = (raw: string): string => {
  if (raw.length < 2) {
    return raw;
  }

  const first = raw[0];
  const last = raw[raw.length - 1];

  if ((first === '"' || first === "'") && first === last) {
    return raw.slice(1, -1);
  }

  return raw;
};

const parseFields = (block: string): Record<string, string> => {
  const fields: Record<string, string> = {};
  const lines = block.split(/\r?\n/);
  let index = 0;

  while (index < lines.length) {
    const match = KEY_VALUE_PATTERN.exec(lines[index]);

    index += 1;

    if (match) {
      const key = match[1];
      const raw = match[2].trim();
      const continuation: string[] = [];

      while (index < lines.length && CONTINUATION_PATTERN.test(lines[index])) {
        continuation.push(lines[index].trim());
        index += 1;
      }

      const isLiteral = raw.startsWith("|");
      const joiner = isLiteral ? "\n" : " ";
      const isBlock = BLOCK_INDICATOR_PATTERN.test(raw);
      const parts = isBlock ? continuation : [unquote(raw), ...continuation];

      fields[key] = parts.join(joiner).trim();
    }
  }

  return fields;
};

export const parseSkillDocument = (source: string): ParsedSkillDocument | null => {
  const match = FRONTMATTER_PATTERN.exec(source);

  if (!match) {
    return null;
  }

  return {
    fields: parseFields(match[1]),
    body: source.slice(match[0].length),
  };
};
