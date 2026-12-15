import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Public origin of the bucket custom domain, without a trailing slash. */
  publicUrl: string;
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }
  return { accountId, accessKeyId, secretAccessKey, bucket, publicUrl };
}

/** Host name of the public bucket domain, or null when R2 is not configured. */
export function getStoragePublicHost(): string | null {
  const publicUrl = process.env.R2_PUBLIC_URL?.trim();
  if (!publicUrl) return null;
  try {
    return new URL(publicUrl).hostname;
  } catch {
    return null;
  }
}

/** Return the object key of a URL on the public bucket domain, or null for other URLs. */
export function storageKeyFromUrl(fileUrl: string, publicUrl: string): string | null {
  let url: URL;
  let base: URL;
  try {
    url = new URL(fileUrl);
    base = new URL(publicUrl);
  } catch {
    return null;
  }
  if (url.origin !== base.origin) return null;
  const prefix = base.pathname.replace(/\/+$/, '');
  if (!url.pathname.startsWith(`${prefix}/`)) return null;
  const key = decodeURIComponent(url.pathname.slice(prefix.length + 1));
  return key || null;
}

export function publicUrlForKey(key: string, publicUrl: string): string {
  return `${publicUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/** Express serves files from the local upload folder at this path. */
export const LOCAL_UPLOADS_ROUTE = '/api/uploads';

const backendDirectory = fileURLToPath(new URL('../..', import.meta.url));

/** Folder for uploads when R2 is not configured. A relative path starts at the Backend folder. */
export function getLocalUploadsDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(backendDirectory, env.UPLOADS_PATH?.trim() || 'data/uploads');
}

/** Start of the stored URL of a local upload, without a trailing slash. */
export function getLocalUploadsPublicUrl(env: NodeJS.ProcessEnv = process.env): string {
  return env.UPLOADS_PUBLIC_URL?.trim().replace(/\/+$/, '') || LOCAL_UPLOADS_ROUTE;
}

/** Return the key of a safe relative file path, or null when the path leaves the folder. */
export function safeUploadKey(key: string): string | null {
  const parts = key.split('/');
  if (
    parts.length === 0 ||
    parts.some((part) => !part || part === '.' || part === '..' || /[\\\0]/.test(part))
  ) {
    return null;
  }
  return parts.join('/');
}

/** Return the key of a local upload URL, or null for other URLs. */
export function localUploadKeyFromUrl(
  fileUrl: string,
  publicUrl: string = getLocalUploadsPublicUrl()
): string | null {
  if (!fileUrl.startsWith(`${publicUrl}/`)) return null;
  let key: string;
  try {
    key = decodeURIComponent(fileUrl.slice(publicUrl.length + 1).split(/[?#]/)[0]);
  } catch {
    return null;
  }
  return safeUploadKey(key);
}

/** Return the absolute file path of a local upload URL, or null for other URLs. */
export function localUploadPath(fileUrl: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const key = localUploadKeyFromUrl(fileUrl, getLocalUploadsPublicUrl(env));
  if (!key) return null;
  const directory = getLocalUploadsDir(env);
  const filePath = path.resolve(directory, key);
  return filePath.startsWith(directory + path.sep) ? filePath : null;
}
