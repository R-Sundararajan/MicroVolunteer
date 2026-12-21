import { imageMaxBytes } from '@microvolunteer/shared';

const invalidImage = 'Choose a valid JPEG, PNG or WebP photo under 5 MB.';

export async function prepareDemoPhoto(file: File) {
  if (file.size > imageMaxBytes) throw new Error(invalidImage);
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => header[index] === byte);
  const webp = String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error(invalidImage);

  const photo = await createImageBitmap(file).catch(() => { throw new Error(invalidImage); });
  try {
    if (photo.width * photo.height > 24_000_000) throw new Error('Choose a photo under 24 megapixels.');
    const scale = Math.min(1, 800 / Math.max(photo.width, photo.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not prepare the photo.');
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/webp', 0.78);
    if (dataUrl.length > 420_000) throw new Error('Choose a smaller photo for this demo.');
    return dataUrl;
  } finally { photo.close(); }
}
