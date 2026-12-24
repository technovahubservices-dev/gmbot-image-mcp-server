import test from 'node:test';
import assert from 'node:assert/strict';
import { detectImageMime, validateImageBuffer } from './imageValidation.js';

test('detects supported image signatures', () => {
  assert.equal(detectImageMime(Buffer.from('89504e470d0a1a0a', 'hex')), 'image/png');
  assert.equal(detectImageMime(Buffer.from('ffd8ff', 'hex')), 'image/jpeg');
  assert.equal(detectImageMime(Buffer.from('RIFFxxxxWEBP')), 'image/webp');
});

test('rejects invalid, mismatched, and oversized image content', () => {
  assert.throws(() => validateImageBuffer(Buffer.from('not-image')), /valid PNG/);
  assert.throws(() => validateImageBuffer(Buffer.from('89504e470d0a1a0a', 'hex'), 'image/jpeg'), /declared image type/);
  assert.throws(() => validateImageBuffer(Buffer.alloc(10 * 1024 * 1024 + 1), 'image/png'), /10 MB/);
});
