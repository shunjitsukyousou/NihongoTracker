import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadCardImage } from '../services/remoteImage.js';
import { localUploadKeyFromUrl, localUploadPath } from '../services/storageConfig.js';
import { FileUploadBatch, deleteFile } from '../services/uploadFile.js';

const file = {
  fieldname: 'avatar',
  originalname: 'avatar.png',
  mimetype: 'image/png',
  size: 2,
  buffer: Buffer.from('ab'),
} as Express.Multer.File;

let uploadsDir = '';

beforeEach(() => {
  uploadsDir = mkdtempSync(path.join(tmpdir(), 'nt-uploads-'));
  for (const name of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL']) {
    vi.stubEnv(name, '');
  }
  vi.stubEnv('UPLOADS_PATH', uploadsDir);
  vi.stubEnv('UPLOADS_PUBLIC_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(uploadsDir, { recursive: true, force: true });
});

describe('local uploads', () => {
  it('writes the file to the upload folder and returns a URL under /api/uploads', async () => {
    const uploaded = await new FileUploadBatch().upload(file);

    expect(uploaded.downloadURL).toMatch(/^\/api\/uploads\/avatars\/avatar-\d+-[\w-]+\.png$/);
    const filePath = localUploadPath(uploaded.downloadURL);
    expect(filePath?.startsWith(uploadsDir)).toBe(true);
    expect(readFileSync(filePath!, 'utf8')).toBe('ab');
  });

  it('deletes the old file after a commit and the new file after a rollback', async () => {
    const first = await new FileUploadBatch().upload(file);
    const batch = new FileUploadBatch();
    const second = await batch.upload(file, first.downloadURL);
    await batch.commit();
    expect(existsSync(localUploadPath(first.downloadURL)!)).toBe(false);
    expect(existsSync(localUploadPath(second.downloadURL)!)).toBe(true);

    const failed = new FileUploadBatch();
    const third = await failed.upload(file);
    await failed.rollback();
    expect(existsSync(localUploadPath(third.downloadURL)!)).toBe(false);
  });

  it('ignores external URLs and paths that leave the upload folder', async () => {
    expect(localUploadKeyFromUrl('https://example.com/a.png')).toBeNull();
    expect(localUploadKeyFromUrl('/api/uploads/../secret')).toBeNull();
    expect(localUploadKeyFromUrl('/api/uploads/%2e%2e/secret')).toBeNull();
    expect(localUploadKeyFromUrl('/api/uploads/a%5C..%5Cb')).toBeNull();
    await expect(deleteFile('/api/uploads/missing.png')).resolves.toBeUndefined();
  });

  it('uses the configured public URL', async () => {
    vi.stubEnv('UPLOADS_PUBLIC_URL', 'http://192.168.0.2:3000/api/uploads/');
    const uploaded = await new FileUploadBatch().upload(file);
    expect(uploaded.downloadURL.startsWith('http://192.168.0.2:3000/api/uploads/avatars/')).toBe(true);
    expect(existsSync(localUploadPath(uploaded.downloadURL)!)).toBe(true);
  });

  it('reads a local upload from the disk for share cards', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#ff0000' },
    })
      .png()
      .toBuffer();
    const uploaded = await new FileUploadBatch().upload({ ...file, buffer: png, size: png.length });

    const image = await downloadCardImage(uploaded.downloadURL);
    expect((await sharp(image).metadata()).format).toBe('webp');
    await expect(downloadCardImage('/api/uploads/missing.png')).rejects.toThrow('Image download failed');
  });
});
