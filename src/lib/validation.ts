import { z } from 'zod';
import { isValidCoverImageUrl } from './image-validation';

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TAG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function normalizeTags(raw: string | string[]): string[] {
  const list = Array.isArray(raw) ? raw : raw.split(',');
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of list) {
    const cleaned = item
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      normalized.push(cleaned);
    }
  }

  return normalized;
}

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Username is required.')
    .max(64, 'Username is too long.'),
  password: z
    .string()
    .min(1, 'Password is required.')
    .max(256, 'Password is too long.'),
});

export const postStatusSchema = z.enum(['draft', 'published']);

export const postPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(200, 'Title must be at most 200 characters.'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .max(120, 'Slug must be at most 120 characters.')
    .regex(
      SLUG_REGEX,
      'Slug must contain only lowercase letters, numbers, and hyphens (e.g., network-troubleshooting-guide).',
    ),
  excerpt: z
    .string()
    .trim()
    .min(1, 'Summary is required.')
    .max(500, 'Summary must be at most 500 characters.'),
  coverImage: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      const trimmed = typeof value === 'string' ? value.trim() : '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((value) => value === null || value.length <= 500, {
      message: 'Cover image URL must be at most 500 characters.',
    })
    .refine((value) => value === null || isValidCoverImageUrl(value), {
      message:
        'Cover image must be a valid https:// URL or an uploaded /api/images/... path.',
    }),
  content: z
    .string()
    .trim()
    .min(1, 'Article content is required.')
    .max(200_000, 'Article content exceeds the 200,000-character limit.'),
  tags: z
    .union([z.string(), z.array(z.string())])
    .default([])
    .transform((value) => normalizeTags(value))
    .pipe(
      z
        .array(
          z
            .string()
            .min(1)
            .max(32, 'Each tag must be at most 32 characters.')
            .regex(
              TAG_REGEX,
              'Tags may only contain lowercase letters, numbers, and hyphens.',
            ),
        )
        .max(10, 'You can add up to 10 tags per article.'),
    ),
  status: postStatusSchema.default('draft'),
});

export const postStatusUpdateSchema = z.object({
  status: postStatusSchema,
});

export const previewPayloadSchema = z.object({
  content: z
    .string()
    .max(200_000, 'Preview content exceeds the 200,000-character limit.'),
});

export const positiveIntIdSchema = z.coerce
  .number()
  .int('Invalid article ID.')
  .positive('Invalid article ID.');

export function formatZodErrors(error: z.ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    const existing = details[key];
    if (existing) {
      existing.push(issue.message);
    } else {
      details[key] = [issue.message];
    }
  }
  return details;
}

export function sanitizeNextPath(nextParam: string | null | undefined): string {
  if (!nextParam) return '/admin';
  const trimmed = nextParam.trim();
  if (
    !trimmed.startsWith('/admin') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\0]/.test(trimmed) ||
    trimmed === '/admin/login'
  ) {
    return '/admin';
  }
  return trimmed;
}

export type LoginInput = z.infer<typeof loginSchema>;
export type PostPayloadInput = z.infer<typeof postPayloadSchema>;
