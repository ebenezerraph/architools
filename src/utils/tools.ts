import type { CollectionEntry } from 'astro:content';

export function sortTools(tools: CollectionEntry<'tools'>[]): CollectionEntry<'tools'>[] {
  return [...tools].sort((a, b) => {
    const diff = b.data.added.getTime() - a.data.added.getTime();
    if (diff !== 0) return diff;
    return a.data.name.localeCompare(b.data.name, 'en', { sensitivity: 'base' });
  });
}
