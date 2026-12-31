import { createRequire } from 'node:module';

export interface ParsedMemoryFile {
  name: string;
  description?: string;
  type: string;
  body: string;
  sourceLabel: string;
  mtimeMs?: number;
}

export interface ParseError {
  error: string;
}

interface FrontmatterData {
  name?: unknown;
  description?: unknown;
  type?: unknown;
  metadata?: { type?: unknown };
}

/**
 * Claude writes notes like `description: Deploys: Thursdays only`, which strict YAML
 * refuses because of the second colon. Puts quotes around such name and description lines.
 */
function quotePlainValues(raw: string): string {
  return raw.replace(/^---[\s\S]*?\n---/, (frontmatter) =>
    frontmatter.replace(/^(name|description):[ \t]+(.+?)[ \t]*(\r?)$/gm, (line, key, value, cr) =>
      /^(["']).*\1$|^[|>][+-]?$/.test(value) ? line : `${key}: ${JSON.stringify(value)}${cr}`,
    ),
  );
}

/**
 * Pure parse of one memory file's raw text. Does not touch the filesystem so it can be
 * unit tested with inline strings; `loadMemoryDir` fills in `mtimeMs` from a real stat.
 */
export function parseMemoryFileContent(raw: string, sourceLabel: string): ParsedMemoryFile | ParseError {
  // gray-matter measured ~6s to import on this filesystem - deferred so callers that
  // never actually parse a file (--version, empty-directory, missing-directory) don't
  // pay that cost. require() caches after the first real call within a process.
  const matter = createRequire(import.meta.url)('gray-matter') as (input: string, options: object) => { data: unknown; content: string };
  let data: FrontmatterData;
  let body: string;
  try {
    // The options object matters: without one, gray-matter caches a file that failed to
    // parse and hands it back as an empty one the next time.
    let parsed: { data: unknown; content: string };
    try {
      parsed = matter(raw, {});
    } catch {
      parsed = matter(quotePlainValues(raw), {});
    }
    data = parsed.data as FrontmatterData;
    body = parsed.content;
  } catch (err) {
    return { error: `invalid frontmatter (${(err as Error).message})` };
  }

  if (typeof data.name !== 'string' || data.name.trim() === '') {
    return { error: 'missing required "name" field' };
  }

  const rawType = data.metadata?.type ?? data.type;
  const type = typeof rawType === 'string' ? rawType : 'reference';

  return {
    name: data.name,
    description: typeof data.description === 'string' ? data.description : undefined,
    type,
    body,
    sourceLabel,
  };
}
