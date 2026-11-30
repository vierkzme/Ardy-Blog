import type { APIRoute } from 'astro';
import { jsonError, jsonResponse } from '../../../lib/http';
import {
  createPost,
  getAllPostsAdmin,
  SlugConflictError,
} from '../../../lib/posts';
import { formatZodErrors, postPayloadSchema } from '../../../lib/validation';

export const GET: APIRoute = async ({ locals, url }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  const rawStatus = url.searchParams.get('status');
  const status =
    rawStatus === 'draft' || rawStatus === 'published' ? rawStatus : 'all';
  const query = url.searchParams.get('q')?.trim() || undefined;

  const result = await getAllPostsAdmin({ status, query });
  return jsonResponse(result);
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'Invalid JSON request body.');
  }

  const parsed = postPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      'Validation failed. Please check the highlighted fields.',
      formatZodErrors(parsed.error),
    );
  }

  try {
    const created = await createPost(parsed.data);
    return jsonResponse({ post: created }, 201);
  } catch (error: unknown) {
    if (error instanceof SlugConflictError) {
      return jsonError(409, error.message, {
        slug: [error.message],
      });
    }
    console.error('Failed to create post:', error);
    return jsonError(500, 'Unable to save article. Please try again.');
  }
};
