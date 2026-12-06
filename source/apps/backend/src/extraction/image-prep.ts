import { createHash } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';
import { AppError } from '../common/app-error';

export type PreparedImage = {
  data: Buffer;
  mimeType: 'image/jpeg';
  sha256: string;
  width: number;
  height: number;
  /** Overlapping zoomed crops (row by row); providers downscale full pages, so small print needs these. */
  tiles: Buffer[];
};

const MIN_SIDE = 300;
const MAX_SIDE = 2400;
const TILE_FROM = 1000;
const OVERLAP = 0.08;

export function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

async function makeTiles(
  data: Buffer,
  width: number,
  height: number,
): Promise<Buffer[]> {
  // Small photos get 2x-upscaled crops so dense tables stay legible.
  const small = Math.min(width, height) < TILE_FROM;
  const rows = !small && height > width * 1.2 ? 3 : 2;
  return cropGrid(data, width, height, 2, rows, small ? 2 : 1);
}

/** Denser 3-column grid, upscaled 2x, for re-reading faint or tilted print. */
export function zoomTiles(image: PreparedImage): Promise<Buffer[]> {
  const rows = image.height > image.width * 1.2 ? 4 : 3;
  return cropGrid(image.data, image.width, image.height, 3, rows, 2);
}

async function cropGrid(
  data: Buffer,
  width: number,
  height: number,
  cols: number,
  rows: number,
  scale: number,
): Promise<Buffer[]> {
  const tileW = Math.min(width, Math.ceil((width / cols) * (1 + OVERLAP)));
  const tileH = Math.min(height, Math.ceil((height / rows) * (1 + OVERLAP)));
  const tiles: Buffer[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const left = Math.min(
        width - tileW,
        Math.round((c * width) / cols - (c ? tileW * OVERLAP : 0)),
      );
      const top = Math.min(
        height - tileH,
        Math.round((r * height) / rows - (r ? tileH * OVERLAP : 0)),
      );
      tiles.push(
        await sharp(data)
          .extract({
            left: Math.max(0, left),
            top: Math.max(0, top),
            width: tileW,
            height: tileH,
          })
          .resize(scale > 1 ? { width: tileW * scale } : undefined)
          .jpeg({ quality: 90 })
          .toBuffer(),
      );
    }
  }
  return tiles;
}

/** Validates the real image format, fixes EXIF rotation and downsizes for the model. */
export async function prepareImage(input: Buffer): Promise<PreparedImage> {
  if (input.length === 0)
    throw new AppError('UNREADABLE_IMAGE', 'The file is empty.');
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new AppError('UNREADABLE_IMAGE');
  }
  if (meta.format !== 'png' && meta.format !== 'jpeg')
    throw new AppError('INVALID_FILE_TYPE');
  if (
    !meta.width ||
    !meta.height ||
    Math.min(meta.width, meta.height) < MIN_SIDE
  ) {
    throw new AppError(
      'UNREADABLE_IMAGE',
      'The image is too small to read. Use a larger scan or photo.',
    );
  }
  try {
    const { data, info } = await sharp(input)
      .rotate()
      .resize({
        width: MAX_SIDE,
        height: MAX_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      mimeType: 'image/jpeg',
      sha256: sha256(input),
      width: info.width,
      height: info.height,
      tiles: await makeTiles(data, info.width, info.height),
    };
  } catch {
    throw new AppError('UNREADABLE_IMAGE');
  }
}
