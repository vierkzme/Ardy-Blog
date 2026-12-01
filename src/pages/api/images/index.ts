import type { APIRoute } from 'astro';
import { jsonError, jsonResponse } from '../../../lib/http';
import {
  detectAllowedImageMime,
  MAX_IMAGE_BYTES,
} from '../../../lib/image-validation';
import { listImageMetadata, saveImage } from '../../../lib/images';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  const items = await listImageMetadata(40);
  return jsonResponse({ images: items });
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return jsonError(401, 'Unauthorized. Please sign in to continue.');
  }

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return jsonError(400, 'Expected multipart/form-data upload.');
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES + 65_536) {
      return jsonError(413, 'Image file exceeds the 2 MB maximum size limit.');
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(400, 'Invalid multipart form payload.');
  }

  const fileEntry = formData.get('file');
  if (!(fileEntry instanceof File)) {
    return jsonError(400, 'Please select an image file to upload.');
  }

  if (fileEntry.size === 0) {
    return jsonError(400, 'Uploaded image file is empty.');
  }

  if (fileEntry.size > MAX_IMAGE_BYTES) {
    return jsonError(413, 'Image file exceeds the 2 MB maximum size limit.');
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());
  if (bytes.byteLength === 0) {
    return jsonError(400, 'Uploaded image file is empty.');
  }

  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return jsonError(413, 'Image file exceeds the 2 MB maximum size limit.');
  }

  const detectedMime = detectAllowedImageMime(bytes);
  if (!detectedMime) {
    return jsonError(
      400,
      'Unsupported or invalid image file. Only PNG, JPEG, WebP, and GIF images are allowed.',
    );
  }

  const saved = await saveImage({
    filename: fileEntry.name,
    mimeType: detectedMime,
    data: bytes,
  });

  return jsonResponse({ image: saved }, 201);
};
