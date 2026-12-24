const supportedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function detectImageMime(buffer) {
  const value = Buffer.from(buffer || []);
  if (value.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (value.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (value.subarray(0, 4).toString('ascii') === 'RIFF' && value.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return '';
}

export function validateImageBuffer(buffer, declaredMime) {
  const value = Buffer.from(buffer || []);
  if (value.length > MAX_IMAGE_BYTES) throw new Error('The image must be 10 MB or smaller.');
  const detectedMime = detectImageMime(value);
  if (!supportedTypes.has(detectedMime)) throw new Error('Downloaded file is not a valid PNG, JPEG or WebP image.');
  if (declaredMime && (!supportedTypes.has(declaredMime) || declaredMime !== detectedMime)) throw new Error('The declared image type does not match its content.');
  return detectedMime;
}
