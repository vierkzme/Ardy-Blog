import type { APIRoute } from 'astro';
import { jsonError, jsonResponse } from '../../../lib/http';
import {
  deletePost,
  SlugConflictError,
  updatePost,
  updatePostStatus,
} from '../../../lib/posts';
import {
  formatZodErrors,
  positiveIntIdSchema,
  postPayloadSchema,
  postStatusUpdateSchema,
} from '../../../lib/validation';

function parsePostId(rawId: string | undefined): number | null {
  const parsed = positiveIntIdSchema.safeParse(rawId);
  return parsed.success ? parsed.data : null;
}

export const PUT: APIRoute = async ({ params, request, locals }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  const postId = parsePostId(params.id);
  if (postId === null) {
    return jsonError(400, 'Invalid article ID.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'Invalid JSON request body.');
  }

  // Support lightweight status-only toggle (Draft <-> Published) from the admin table
  if (
    body !== null &&
    typeof body === 'object' &&
    !Array.isArray(body) &&
    Object.keys(body).length === 1 &&
    'status' in body
  ) {
    const statusParsed = postStatusUpdateSchema.safeParse(body);
    if (!statusParsed.success) {
      return jsonError(
        400,
        'Invalid status value.',
        formatZodErrors(statusParsed.error),
      );
    }

    const updated = await updatePostStatus(postId, statusParsed.data.status);
    if (!updated) {
      return jsonError(404, 'Article not found.');
    }
    return jsonResponse({ post: updated });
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
    const updated = await updatePost(postId, parsed.data);
    if (!updated) {
      return jsonError(404, 'Article not found.');
    }
    return jsonResponse({ post: updated });
  } catch (error: unknown) {
    if (error instanceof SlugConflictError) {
      return jsonError(409, error.message, {
        slug: [error.message],
      });
    }
    console.error('Failed to update post:', error);
    return jsonError(500, 'Unable to update article. Please try again.');
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  const postId = parsePostId(params.id);
  if (postId === null) {
    return jsonError(400, 'Invalid article ID.');
  }

  const deleted = await deletePost(postId);
  if (!deleted) {
    return jsonError(404, 'Article not found.');
  }

  return jsonResponse({ ok: true, id: postId });
};
