import { createHash } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';
import { AppError } from '../common/app-error';

export type PreparedImage = {
  data: Buffer;
  mimeType: 'image/jpeg';
  sha256: string;
  width: number;
  height: number;
};

const MIN_SIDE = 300;
const MAX_SIDE = 2400;

export function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

/** Validates the real image format, fixes EXIF rotation and downsizes for the model. */
export async function prepareImage(input: Buffer): Promise<PreparedImage> {
  if (input.length === 0) throw new AppError('UNREADABLE_IMAGE', 'The file is empty.');
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new AppError('UNREADABLE_IMAGE');
  }
  if (meta.format !== 'png' && meta.format !== 'jpeg') throw new AppError('INVALID_FILE_TYPE');
  if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < MIN_SIDE) {
    throw new AppError('UNREADABLE_IMAGE', 'The image is too small to read. Use a larger scan or photo.');
  }
  try {
    const { data, info } = await sharp(input)
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
    return { data, mimeType: 'image/jpeg', sha256: sha256(input), width: info.width, height: info.height };
  } catch {
    throw new AppError('UNREADABLE_IMAGE');
  }
}
