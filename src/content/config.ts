import { defineCollection, z } from 'astro:content';

const missions = defineCollection({
  schema: z.object({
    title: z.string(),
    title_cn: z.string(),
    cover: z.string(),
    model: z.array(z.string()),
    category: z.array(z.string()),
    tags: z.array(z.string()),
    video: z.string().url().optional(),
    date: z.date(),
    featured: z.boolean().default(false),
  }),
});

const prompts = defineCollection({
  schema: z.object({
    title: z.string(),
    title_cn: z.string(),
    model: z.string(),
    prompt_en: z.string(),
    prompt_cn: z.string(),
    tags: z.array(z.string()),
    date: z.date(),
  }),
});

export const collections = { missions, prompts };
