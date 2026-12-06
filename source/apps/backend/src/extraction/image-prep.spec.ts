import sharp from 'sharp';
import { prepareImage, zoomTiles } from './image-prep';

async function image(
  width: number,
  height: number,
  format: 'png' | 'jpeg' | 'webp',
  orientation?: number,
) {
  let img = sharp({
    create: { width, height, channels: 3, background: '#ffffff' },
  });
  if (orientation) img = img.withMetadata({ orientation });
  return img.toFormat(format).toBuffer();
}

describe('prepareImage', () => {
  it('accepts PNG and JPEG and re-encodes as JPEG with a stable hash', async () => {
    for (const format of ['png', 'jpeg'] as const) {
      const input = await image(800, 1000, format);
      const out = await prepareImage(input);
      expect(out.mimeType).toBe('image/jpeg');
      expect(out.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect((await prepareImage(input)).sha256).toBe(out.sha256);
    }
  });

  it('applies EXIF rotation', async () => {
    const out = await prepareImage(await image(1000, 600, 'jpeg', 6));
    expect([out.width, out.height]).toEqual([600, 1000]);
  });

  it('downscales large images to at most 2400px', async () => {
    const out = await prepareImage(await image(4000, 3000, 'png'));
    expect(Math.max(out.width, out.height)).toBe(2400);
  });

  it('adds overlapping zoomed tiles, upscaled for small photos', async () => {
    const page = await prepareImage(await image(1653, 2339, 'png'));
    expect(page.tiles).toHaveLength(6);
    const tile = await sharp(page.tiles[0]).metadata();
    expect(tile.width).toBeGreaterThan(1653 / 2);
    const small = await prepareImage(await image(720, 790, 'png'));
    expect(small.tiles).toHaveLength(4);
    expect((await sharp(small.tiles[0]).metadata()).width).toBeGreaterThan(720);
  });

  it('builds a denser 2x-upscaled grid for re-reads', async () => {
    const page = await prepareImage(await image(1653, 2339, 'png'));
    const zoom = await zoomTiles(page);
    expect(zoom).toHaveLength(12);
    expect((await sharp(zoom[0]).metadata()).width).toBeGreaterThan(1653 / 2);
  });

  it('rejects other formats', async () => {
    await expect(
      prepareImage(await image(800, 800, 'webp')),
    ).rejects.toMatchObject({ code: 'INVALID_FILE_TYPE' });
  });

  it.each([
    ['empty', Buffer.alloc(0)],
    ['corrupt', Buffer.from('not an image at all')],
  ])('rejects %s files as unreadable', async (_name, buf) => {
    await expect(prepareImage(buf)).rejects.toMatchObject({
      code: 'UNREADABLE_IMAGE',
    });
  });

  it('rejects tiny images as unreadable', async () => {
    await expect(
      prepareImage(await image(120, 90, 'png')),
    ).rejects.toMatchObject({ code: 'UNREADABLE_IMAGE' });
  });
});
