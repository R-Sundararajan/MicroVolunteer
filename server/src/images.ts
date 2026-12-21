import multer from 'multer';
import sharp from 'sharp';
import { imageMaxBytes, storedImageMaxBytes } from '@microvolunteer/shared';
import { HttpError } from './http.js';

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: imageMaxBytes, files: 1, fields: 8, fieldSize: 8192, parts: 10 },
}).single('image');

export async function normalizeImage(file: Express.Multer.File | undefined) {
  if (!file) return undefined;
  try {
    const source = sharp(file.buffer, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const info = await source.metadata();
    if (!info.format || !['jpeg', 'png', 'webp'].includes(info.format) || (info.pages ?? 1) > 1) {
      throw new Error('Unsupported image');
    }
    const output = await source.autoOrient().resize({
      width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true,
    }).webp({ quality: 74 }).toBuffer();
    if (output.length > storedImageMaxBytes) throw new Error('Output too large');
    return output;
  } catch {
    throw new HttpError(422, 'Upload a valid still JPEG, PNG or WebP under 5 MB. Very large or damaged images cannot be processed.');
  }
}
