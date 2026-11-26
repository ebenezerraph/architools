import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { PRICE_OPTIONS } from './config/pricing';

const tools = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/tools' }),
  schema: z.object({
    name: z.string(),
    url: z.string().url(),
    description: z.string(),
    categories: z.array(z.string()).default([]),
    price: z.enum(PRICE_OPTIONS),
    thumbnail: z.string().optional().nullable(),
    added: z.coerce.date(),
  }),
});

const categories = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/categories' }),
  schema: z.object({
    name: z.string(),
    icon: z.string().default('shapes'),
    customIcon: z.string().optional().nullable(),
    order: z.coerce.number().default(0),
  }),
});

export const collections = { tools, categories };
