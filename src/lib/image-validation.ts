export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_IMAGE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number];

export const IMAGE_ID_REGEX = /^[a-f0-9]{32}$/;
const INTERNAL_IMAGE_PATH_REGEX = /^\/api\/images\/[a-f0-9]{32}$/;

/**
 * Validates raster image binary signatures using file magic bytes rather than
 * trusting client-supplied MIME headers or filenames. Explicitly rejects SVG.
 */
export function detectAllowedImageMime(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 12) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif';
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Strips unsafe path/header characters from uploaded image filenames.
 */
export function sanitizeImageFilename(rawName: string | undefined | null): string {
  const base = (rawName ?? '')
    .split(/[/\\]/)
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return base || 'image';
}

/**
 * Validates that a cover image URL is either an uploaded internal image path
 * (`/api/images/<32-hex>`) or a valid http/https URL (rejecting javascript:, data:, //).
 */
export function isValidCoverImageUrl(value: string): boolean {
  if (INTERNAL_IMAGE_PATH_REGEX.test(value)) {
    return true;
  }
  if (value.startsWith('//') || /[\s\r\n\0]/.test(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidImageId(id: string | undefined | null): id is string {
  return Boolean(id && IMAGE_ID_REGEX.test(id));
}
