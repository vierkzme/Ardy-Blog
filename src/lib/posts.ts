import { and, count, desc, eq, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db';
import { posts, type Post, type PostStatus } from '../db/schema';
import { calculateReadingStats } from './reading-time';
import { normalizeTags, type PostPayloadInput } from './validation';

export class SlugConflictError extends Error {
  constructor(slug: string) {
    super(`An article with slug "${slug}" already exists.`);
    this.name = 'SlugConflictError';
  }
}

export interface PostSummary {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  coverImage: string | null;
  content: string;
  tags: string[];
  status: PostStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  readingTimeMinutes: number;
}

export interface PaginatedPosts {
  items: PostSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TagCount {
  tag: string;
  count: number;
}

export function parseTagsJson(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return normalizeTags(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // Fallback for legacy comma-separated string
  }
  return normalizeTags(raw);
}

export function toPostSummary(row: Post): PostSummary {
  const { readingTimeMinutes } = calculateReadingStats(row.content);
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    coverImage: row.coverImage ?? null,
    content: row.content,
    tags: parseTagsJson(row.tags),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    readingTimeMinutes,
  };
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function isUniqueSlugError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}`
      : String(error);
  return (
    message.includes('UNIQUE constraint failed') &&
    (message.includes('posts.slug') || message.includes('slug'))
  );
}

export async function getLatestPublishedPosts(limit = 5): Promise<PostSummary[]> {
  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.status, 'published'))
    .orderBy(desc(posts.publishedAt), desc(posts.createdAt))
    .limit(limit);

  return rows.map(toPostSummary);
}

export async function getPublishedPosts(options: {
  page?: number;
  pageSize?: number;
  tag?: string;
  query?: string;
}): Promise<PaginatedPosts> {
  const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 6));
  const requestedPage = Math.max(1, Math.floor(options.page ?? 1));

  const conditions: SQL[] = [eq(posts.status, 'published')];

  const cleanTag = options.tag ? normalizeTags(options.tag)[0] : undefined;
  if (cleanTag) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${posts.tags}) WHERE lower(json_each.value) = ${cleanTag})`,
    );
  }

  const cleanQuery = options.query?.trim().toLowerCase();
  if (cleanQuery) {
    const pattern = `%${escapeLikePattern(cleanQuery)}%`;
    const searchCondition = or(
      sql`lower(${posts.title}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${posts.excerpt}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${posts.content}) LIKE ${pattern} ESCAPE '\\'`,
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const whereClause = and(...conditions);

  const countRows = await db
    .select({ total: count() })
    .from(posts)
    .where(whereClause);

  const total = countRows[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(requestedPage, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = await db
    .select()
    .from(posts)
    .where(whereClause)
    .orderBy(desc(posts.publishedAt), desc(posts.createdAt))
    .limit(pageSize)
    .offset(offset);

  return {
    items: rows.map(toPostSummary),
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

export async function getPublishedPostBySlug(
  slug: string,
): Promise<PostSummary | null> {
  const rows = await db
    .select()
    .from(posts)
    .where(and(eq(posts.slug, slug), eq(posts.status, 'published')))
    .limit(1);

  const row = rows[0];
  return row ? toPostSummary(row) : null;
}

export async function getAllPublishedPostsForFeed(): Promise<PostSummary[]> {
  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.status, 'published'))
    .orderBy(desc(posts.publishedAt), desc(posts.createdAt));

  return rows.map(toPostSummary);
}

export async function getAllPublishedTags(): Promise<TagCount[]> {
  const rows = await db
    .select({ tags: posts.tags })
    .from(posts)
    .where(eq(posts.status, 'published'));

  const counts = new Map<string, number>();
  for (const row of rows) {
    const parsedTags = parseTagsJson(row.tags);
    for (const tag of parsedTags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, tagCount]) => ({ tag, count: tagCount }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function getAllPostsAdmin(options?: {
  status?: PostStatus | 'all';
  query?: string;
}): Promise<{
  items: PostSummary[];
  stats: { total: number; published: number; draft: number };
}> {
  const allRows = await db
    .select({ status: posts.status })
    .from(posts);

  let published = 0;
  let draft = 0;
  for (const row of allRows) {
    if (row.status === 'published') published += 1;
    else draft += 1;
  }

  const conditions: SQL[] = [];
  if (options?.status && options.status !== 'all') {
    conditions.push(eq(posts.status, options.status));
  }

  const cleanQuery = options?.query?.trim().toLowerCase();
  if (cleanQuery) {
    const pattern = `%${escapeLikePattern(cleanQuery)}%`;
    const searchCondition = or(
      sql`lower(${posts.title}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${posts.slug}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${posts.excerpt}) LIKE ${pattern} ESCAPE '\\'`,
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(posts)
          .where(and(...conditions))
          .orderBy(desc(posts.updatedAt), desc(posts.createdAt))
      : await db
          .select()
          .from(posts)
          .orderBy(desc(posts.updatedAt), desc(posts.createdAt));

  return {
    items: rows.map(toPostSummary),
    stats: {
      total: allRows.length,
      published,
      draft,
    },
  };
}

export async function getPostById(id: number): Promise<PostSummary | null> {
  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.id, id))
    .limit(1);

  const row = rows[0];
  return row ? toPostSummary(row) : null;
}

export async function createPost(input: PostPayloadInput): Promise<PostSummary> {
  const now = new Date();
  const publishedAt = input.status === 'published' ? now : null;

  try {
    const inserted = await db
      .insert(posts)
      .values({
        title: input.title,
        slug: input.slug,
        excerpt: input.excerpt,
        coverImage: input.coverImage,
        content: input.content,
        tags: JSON.stringify(input.tags),
        status: input.status,
        createdAt: now,
        updatedAt: now,
        publishedAt,
      })
      .returning();

    const row = inserted[0];
    if (!row) {
      throw new Error('Failed to create article.');
    }
    return toPostSummary(row);
  } catch (error: unknown) {
    if (isUniqueSlugError(error)) {
      throw new SlugConflictError(input.slug);
    }
    throw error;
  }
}

export async function updatePost(
  id: number,
  input: PostPayloadInput,
): Promise<PostSummary | null> {
  const existing = await getPostById(id);
  if (!existing) {
    return null;
  }

  const now = new Date();
  const publishedAt =
    input.status === 'published' ? (existing.publishedAt ?? now) : null;

  try {
    const updated = await db
      .update(posts)
      .set({
        title: input.title,
        slug: input.slug,
        excerpt: input.excerpt,
        coverImage: input.coverImage,
        content: input.content,
        tags: JSON.stringify(input.tags),
        status: input.status,
        updatedAt: now,
        publishedAt,
      })
      .where(eq(posts.id, id))
      .returning();

    const row = updated[0];
    return row ? toPostSummary(row) : null;
  } catch (error: unknown) {
    if (isUniqueSlugError(error)) {
      throw new SlugConflictError(input.slug);
    }
    throw error;
  }
}

export async function updatePostStatus(
  id: number,
  status: PostStatus,
): Promise<PostSummary | null> {
  const existing = await getPostById(id);
  if (!existing) {
    return null;
  }

  const now = new Date();
  const publishedAt =
    status === 'published' ? (existing.publishedAt ?? now) : null;

  const updated = await db
    .update(posts)
    .set({
      status,
      updatedAt: now,
      publishedAt,
    })
    .where(eq(posts.id, id))
    .returning();

  const row = updated[0];
  return row ? toPostSummary(row) : null;
}

export async function deletePost(id: number): Promise<boolean> {
  const deleted = await db
    .delete(posts)
    .where(eq(posts.id, id))
    .returning({ id: posts.id });

  return deleted.length > 0;
}
