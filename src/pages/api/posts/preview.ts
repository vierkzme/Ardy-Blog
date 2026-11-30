import type { APIRoute } from 'astro';
import { jsonError, jsonResponse } from '../../../lib/http';
import { renderMarkdown } from '../../../lib/markdown';
import { formatZodErrors, previewPayloadSchema } from '../../../lib/validation';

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

  const parsed = previewPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      'Invalid preview payload.',
      formatZodErrors(parsed.error),
    );
  }

  const rendered = renderMarkdown(parsed.data.content);
  return jsonResponse(rendered);
};
