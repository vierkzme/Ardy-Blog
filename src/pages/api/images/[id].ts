import type { APIRoute } from 'astro';
import { jsonError, jsonResponse } from '../../../lib/http';
import { isValidImageId } from '../../../lib/image-validation';
import { deleteImageById, getImageById } from '../../../lib/images';

export const GET: APIRoute = async ({ params }) => {
  const id = params.id?.trim();
  if (!isValidImageId(id)) {
    return new Response('Image not found.', { status: 404 });
  }

  const image = await getImageById(id);
  if (!image) {
    return new Response('Image not found.', { status: 404 });
  }

  return new Response(new Uint8Array(image.data), {
    status: 200,
    headers: {
      'Content-Type': image.mimeType,
      'Content-Length': String(image.sizeBytes),
      'Content-Disposition': `inline; filename="${image.filename}"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  const id = params.id?.trim();
  if (!isValidImageId(id)) {
    return jsonError(400, 'Invalid image ID.');
  }

  const deleted = await deleteImageById(id);
  if (!deleted) {
    return jsonError(404, 'Image not found.');
  }

  return jsonResponse({ ok: true, id });
};
