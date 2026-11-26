import { defineCollection, z } from 'astro:content';

const tools = defineCollection({
  type: 'content',
  schema: z.object({
    name: z.string(),
    url: z.string().url(),
    description: z.string(),
    categories: z.array(z.string()),
    price: z.enum(['Free', 'Freemium', 'Paid']),
    thumbnail: z.string().optional(),
    added: z.date(),
  }),
});

const categories = defineCollection({
  type: 'data',
  schema: z.object({
    name: z.string(),
    icon: z.string().default('shapes'),
    customIcon: z.string().optional(),
    order: z.number(),
  }),
});

export const collections = { tools, categories };
