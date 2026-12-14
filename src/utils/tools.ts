import fs from 'node:fs';
import path from 'node:path';
import type { CollectionEntry } from 'astro:content';

const TOOLS_DIR = path.resolve(process.cwd(), 'src/content/tools');

function getToolTimestamp(tool: CollectionEntry<'tools'>): number {
  if (tool.data.added instanceof Date && !Number.isNaN(tool.data.added.getTime())) {
    return tool.data.added.getTime();
  }
  const mdPath = path.join(TOOLS_DIR, `${tool.id}.md`);
  if (fs.existsSync(mdPath)) {
    return fs.statSync(mdPath).mtimeMs;
  }
  return 0;
}

export function sortTools(tools: CollectionEntry<'tools'>[]): CollectionEntry<'tools'>[] {
  return [...tools].sort((a, b) => {
    const diff = getToolTimestamp(b) - getToolTimestamp(a);
    if (diff !== 0) return diff;
    return a.data.name.localeCompare(b.data.name, 'en', { sensitivity: 'base' });
  });
}
