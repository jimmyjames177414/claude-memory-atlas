import { describe, it, expect } from 'vitest';
import { parseMemoryFileContent } from '../src/parse.js';

describe('parseMemoryFileContent', () => {
  it('parses a well-formed memory file into the expected node shape', () => {
    const raw = `---
name: sample-slug
description: A one-line summary.
metadata:
  type: project
---
Some body text with a [[wikilink]].`;

    const result = parseMemoryFileContent(raw, 'sample-slug.md');

    expect('error' in result).toBe(false);
    if ('error' in result) return;
    expect(result.name).toBe('sample-slug');
    expect(result.description).toBe('A one-line summary.');
    expect(result.type).toBe('project');
    expect(result.body).toContain('[[wikilink]]');
    expect(result.sourceLabel).toBe('sample-slug.md');
  });

  it('defaults type to "reference" when metadata.type is absent', () => {
    const raw = `---
name: no-type-slug
---
Body.`;
    const result = parseMemoryFileContent(raw, 'no-type-slug.md');
    expect('error' in result).toBe(false);
    if ('error' in result) return;
    expect(result.type).toBe('reference');
  });

  it('skips a file missing the required name field, without throwing', () => {
    const raw = `---
description: No name here.
metadata:
  type: reference
---
Body text.`;

    expect(() => parseMemoryFileContent(raw, 'broken.md')).not.toThrow();
    const result = parseMemoryFileContent(raw, 'broken.md');
    expect('error' in result).toBe(true);
  });

  it('skips a file whose name field is an empty string', () => {
    const raw = `---
name: "   "
---
Body.`;
    const result = parseMemoryFileContent(raw, 'blank-name.md');
    expect('error' in result).toBe(true);
  });

  it('reads a description that holds a colon and a space without quotes', () => {
    const raw = '---\nname: deploys\ndescription: Deploys: "Thursdays" only\nmetadata:\n  type: project\n---\ndescription: body text stays: as it is\n';
    for (const text of [raw, raw, raw.replaceAll('\n', '\r\n')]) {
      const result = parseMemoryFileContent(text, 'deploys.md');
      if ('error' in result) throw new Error(result.error);
      expect(result.name).toBe('deploys');
      expect(result.description).toBe('Deploys: "Thursdays" only');
      expect(result.type).toBe('project');
      expect(result.body.trim()).toBe('description: body text stays: as it is');
    }
  });

  it('still reports frontmatter that is broken in another way, every time', () => {
    const raw = '---\nname: broken\nmetadata: [unclosed\n---\nBody.';
    for (let i = 0; i < 2; i++) {
      expect(parseMemoryFileContent(raw, 'broken.md')).toEqual({ error: expect.stringContaining('invalid frontmatter') });
    }
  });

  it('never runs a note that is written as a program', () => {
    const ran = globalThis as { atlasRan?: boolean };
    for (const kind of ['js', 'javascript']) {
      const raw = `---${kind}\n{ name: (globalThis.atlasRan = true) && 'x' }\n---\nBody.`;
      expect(parseMemoryFileContent(raw, 'program.md')).toEqual({ error: expect.stringContaining('is not run') });
    }
    expect(ran.atlasRan).toBeUndefined();
  });

  it('reads a type at the top level, and prefers metadata.type when both are there', () => {
    expect(parseMemoryFileContent('---\nname: a\ntype: feedback\n---\nBody.', 'a.md')).toMatchObject({ type: 'feedback' });
    expect(
      parseMemoryFileContent('---\nname: a\ntype: feedback\nmetadata:\n  type: user\n---\nBody.', 'a.md'),
    ).toMatchObject({ type: 'user' });
  });
});
