import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { apiError } from '../i18n/errorCodes.js';
import {
  getLocalUploadsDir,
  getLocalUploadsPublicUrl,
  getR2Config,
  localUploadPath,
  publicUrlForKey,
  safeUploadKey,
  storageKeyFromUrl,
  type R2Config,
} from './storageConfig.js';

/** Object names are unique and never reused, so browsers and the CDN can cache them forever. */
export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

type fileResponse = {
  message: string;
  name: string;
  type: string;
  size: number;
  downloadURL: string;
};

type UploadValidationOptions = {
  maxFileSizeBytes?: number;
  allowedMimeTypes?: string[];
};

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
];

const DEFAULT_MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;

// The static file server reads the content type from the extension.
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

let client: { config: R2Config; s3: S3Client } | null = null;

/**
 * Create the client on first use, so imports and tests do not need R2 credentials.
 * Without R2 credentials, uploads go to the local upload folder.
 */
function getStorage() {
  if (client) return client;
  const config = getR2Config();
  if (!config) return null;
  client = {
    config,
    s3: new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    }),
  };
  return client;
}

function formatMaxSize(maxBytes: number): string {
  const maxMb = maxBytes / (1024 * 1024);
  return Number.isInteger(maxMb) ? `${maxMb}` : maxMb.toFixed(1);
}

function validateImageFile(
  file: Express.Multer.File,
  options: UploadValidationOptions = {}
): void {
  const allowedMimeTypes = options.allowedMimeTypes ?? ALLOWED_MIME_TYPES;
  const maxFileSizeBytes =
    options.maxFileSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;

  if (!allowedMimeTypes.includes(file.mimetype)) {
    throw apiError(
      'upload.invalidImageType',
      400,
      'Only image files are allowed (JPEG, PNG, GIF, WebP, SVG)'
    );
  }

  if (file.size > maxFileSizeBytes) {
    throw apiError(
      'upload.fileTooLarge',
      400,
      `File size exceeds the ${formatMaxSize(maxFileSizeBytes)}MB limit`,
      { max: formatMaxSize(maxFileSizeBytes) }
    );
  }
}

async function uploadFile(
  file: Express.Multer.File,
  options: UploadValidationOptions = {}
): Promise<fileResponse> {
  validateImageFile(file, options);

  const storage = getStorage();
  const key = `${file.fieldname}s/${file.fieldname}-${Date.now()}-${randomUUID()}`;
  let downloadURL: string;

  if (storage) {
    try {
      await storage.s3.send(
        new PutObjectCommand({
          Bucket: storage.config.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          CacheControl: IMMUTABLE_CACHE_CONTROL,
        })
      );
    } catch (error) {
      console.error('R2 upload error:', error);
      throw apiError('upload.storageFailed', 500, 'Error uploading file to storage');
    }
    downloadURL = publicUrlForKey(key, storage.config.publicUrl);
  } else {
    const localKey = safeUploadKey(`${key}${EXTENSIONS[file.mimetype] ?? ''}`);
    if (!localKey) {
      throw apiError('upload.storageFailed', 500, 'Error uploading file to storage');
    }
    const filePath = path.join(getLocalUploadsDir(), localKey);
    try {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, file.buffer, { flag: 'wx' });
    } catch (error) {
      console.error('Local upload error:', error);
      throw apiError('upload.storageFailed', 500, 'Error uploading file to storage');
    }
    downloadURL = publicUrlForKey(localKey, getLocalUploadsPublicUrl());
  }

  return {
    message: 'File uploaded successfully',
    name: file.originalname,
    type: file.mimetype,
    size: file.size,
    downloadURL,
  };
}

export class FileUploadBatch {
  private oldUrls: string[] = [];

  private newUrls: string[] = [];

  private committed = false;

  remove(url?: string) {
    if (url) this.oldUrls.push(url);
  }

  async upload(file: Express.Multer.File, oldUrl?: string, options: UploadValidationOptions = {}) {
    const uploaded = await uploadFile(file, options);
    this.newUrls.push(uploaded.downloadURL);
    this.remove(oldUrl);
    return uploaded;
  }

  // Call only after the database stores the new URLs.
  async commit() {
    this.committed = true;
    await Promise.all(this.oldUrls.map(deleteFile));
  }

  async rollback() {
    if (!this.committed) await Promise.all(this.newUrls.map(deleteFile));
  }
}

/**
 * Delete an uploaded file from the R2 bucket or the local upload folder.
 * URLs on other hosts, such as external links, are skipped.
 * Failures are logged and not thrown, so they do not block user updates.
 */
export async function deleteFile(fileUrl: string): Promise<void> {
  if (!fileUrl) return;

  const filePath = localUploadPath(fileUrl);
  if (filePath) {
    await unlink(filePath).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') {
        console.error('Error deleting a local upload:', { url: fileUrl, error });
      }
    });
    return;
  }

  const storage = getStorage();
  if (!storage) return;

  const key = storageKeyFromUrl(fileUrl, storage.config.publicUrl);
  if (!key) return;

  try {
    await storage.s3.send(
      new DeleteObjectCommand({ Bucket: storage.config.bucket, Key: key })
    );
  } catch (error) {
    console.error('Error deleting file from R2:', { url: fileUrl, error });
  }
}

export default uploadFile;
