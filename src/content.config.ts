import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const guides = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/guides' }),
  schema: z.object({
    title: z.string(),
    seoTitle: z.string(),
    description: z.string(),
    updated: z.string(),
    order: z.number(),
    calculator: z.string().optional(),
    sources: z.array(z.object({ label: z.string(), url: z.string(), date: z.string().optional() })).default([]),
  }),
});

export const collections = { guides };
