import { randomBytes } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db';
import { images } from '../db/schema';
import {
  isValidImageId,
  sanitizeImageFilename,
  type AllowedImageMime,
} from './image-validation';

export interface ImageMetadata {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface StoredImageRecord extends ImageMetadata {
  data: Buffer;
}

function toImageUrl(id: string): string {
  return `/api/images/${id}`;
}

export async function saveImage(input: {
  filename: string;
  mimeType: AllowedImageMime;
  data: Uint8Array;
}): Promise<ImageMetadata> {
  const id = randomBytes(16).toString('hex');
  const filename = sanitizeImageFilename(input.filename);
  const buffer = Buffer.from(input.data);
  const createdAt = new Date();

  await db.insert(images).values({
    id,
    filename,
    mimeType: input.mimeType,
    sizeBytes: buffer.byteLength,
    data: buffer,
    createdAt,
  });

  return {
    id,
    url: toImageUrl(id),
    filename,
    mimeType: input.mimeType,
    sizeBytes: buffer.byteLength,
    createdAt,
  };
}

export async function getImageById(id: string): Promise<StoredImageRecord | null> {
  if (!isValidImageId(id)) {
    return null;
  }

  const rows = await db
    .select()
    .from(images)
    .where(eq(images.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    url: toImageUrl(row.id),
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    data: Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data),
    createdAt: row.createdAt,
  };
}

export async function listImageMetadata(limit = 30): Promise<ImageMetadata[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = await db
    .select({
      id: images.id,
      filename: images.filename,
      mimeType: images.mimeType,
      sizeBytes: images.sizeBytes,
      createdAt: images.createdAt,
    })
    .from(images)
    .orderBy(desc(images.createdAt))
    .limit(safeLimit);

  return rows.map((row) => ({
    ...row,
    url: toImageUrl(row.id),
  }));
}

export async function deleteImageById(id: string): Promise<boolean> {
  if (!isValidImageId(id)) {
    return false;
  }

  const deleted = await db
    .delete(images)
    .where(eq(images.id, id))
    .returning({ id: images.id });

  return deleted.length > 0;
}
