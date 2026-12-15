import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { Readable, type Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import mongoose from 'mongoose';
import { customError } from '../middlewares/errorMiddleware.js';

export const BACKUP_FORMAT = 'nihongotracker-backup';
export const BACKUP_VERSION = 1;

/**
 * These collections hold sessions, presence, and caches that the server rebuilds.
 * A backup leaves them out, and an import does not change them.
 */
export const BACKUP_EXCLUDED_COLLECTIONS = new Set([
  'mobilesessions',
  'textsessions',
  'companionpresences',
  'vntastes',
  'anilisttastes',
  'anilisttastesyncstates',
  'vncharacters',
]);

const INSERT_BATCH_SIZE = 500;
// An import writes to these temporary collections first.
const RESTORE_PREFIX = 'backup_restore.';
const { EJSON } = mongoose.mongo.BSON;

interface BackupHeader {
  format: string;
  version: number;
  createdAt: string;
}

interface BackupLine {
  c: string;
  d: Record<string, unknown>;
}

export interface BackupSummary {
  collections: number;
  documents: number;
}

function database() {
  const db = mongoose.connection.db;
  if (!db) throw new customError('The database is not connected', 503);
  return db;
}

function isBackedUp(name: string) {
  return (
    !name.startsWith('system.') &&
    !name.startsWith(RESTORE_PREFIX) &&
    !BACKUP_EXCLUDED_COLLECTIONS.has(name)
  );
}

async function backupCollectionNames() {
  const collections = await database().listCollections({}, { nameOnly: true }).toArray();
  return collections
    .map((collection) => collection.name)
    .filter(isBackedUp)
    .sort();
}

async function writeLine(output: Writable, line: string) {
  if (!output.write(`${line}\n`)) await once(output, 'drain');
}

/** Writes every collection to one gzip file of Extended JSON lines. */
export async function exportBackup(output: Writable): Promise<BackupSummary> {
  const gzip = createGzip();
  gzip.pipe(output);
  const header: BackupHeader = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
  };
  await writeLine(gzip, JSON.stringify(header));

  const names = await backupCollectionNames();
  let documents = 0;
  for (const name of names) {
    // Canonical Extended JSON keeps ObjectIds, dates, and number types exact.
    for await (const doc of database().collection(name).find({})) {
      await writeLine(gzip, EJSON.stringify({ c: name, d: doc }, { relaxed: false }));
      documents += 1;
    }
  }

  gzip.end();
  await once(output, 'finish');
  return { collections: names.length, documents };
}

async function decompressIfNeeded(input: Readable): Promise<Readable> {
  const iterator = input[Symbol.asyncIterator]();
  const first = await iterator.next();
  const head = first.done ? Buffer.alloc(0) : Buffer.from(first.value as Buffer);
  async function* chunks() {
    if (head.length > 0) yield head;
    for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
      yield next.value as Buffer;
    }
  }
  const raw = Readable.from(chunks());
  // A gzip file starts with the bytes 1f 8b. Plain JSON lines are also accepted.
  if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;
  const gunzip = createGunzip();
  pipeline(raw, gunzip).catch(() => undefined);
  return gunzip;
}

function parseHeader(line: string | undefined) {
  let header: Partial<BackupHeader> | null = null;
  try {
    header = line ? (JSON.parse(line) as Partial<BackupHeader>) : null;
  } catch {
    header = null;
  }
  if (!header || header.format !== BACKUP_FORMAT) {
    throw new customError('This file is not a NihongoTracker backup', 400);
  }
  if (header.version !== BACKUP_VERSION) {
    throw new customError(`Backup version ${header.version} is not supported`, 400);
  }
}

function invalidLine(lineNumber: number) {
  return new customError(`Line ${lineNumber} of the backup is not valid`, 400);
}

async function dropRestoreCollections() {
  const collections = await database().listCollections({}, { nameOnly: true }).toArray();
  for (const { name } of collections) {
    if (name.startsWith(RESTORE_PREFIX)) await database().collection(name).drop();
  }
}

async function copyIndexes(from: string, to: string) {
  const db = database();
  const existing = await db.listCollections({ name: from }, { nameOnly: true }).toArray();
  if (existing.length === 0) return;
  const specs = (await db.collection(from).indexes())
    .filter((index) => index.name !== '_id_')
    .map(({ v: _version, ns: _namespace, ...spec }) => spec);
  if (specs.length > 0) {
    await db.collection(to).createIndexes(specs as Parameters<mongoose.mongo.Collection['createIndexes']>[0]);
  }
}

/**
 * Replaces the data with the contents of a backup file.
 * The data is first written to temporary collections.
 * The current data changes only after the whole file is read and indexed.
 * Collections that the backup does not contain are emptied.
 */
export async function importBackup(input: Readable): Promise<BackupSummary> {
  const lines = createInterface({ input: await decompressIfNeeded(input), crlfDelay: Infinity });
  const iterator = lines[Symbol.asyncIterator]();
  const first = await iterator.next();
  parseHeader(first.done ? undefined : first.value);

  const db = database();
  await dropRestoreCollections();
  const imported = new Set<string>();
  let documents = 0;
  let lineNumber = 1;
  let batchName = '';
  let batch: Record<string, unknown>[] = [];
  const flush = async () => {
    if (batch.length === 0) return;
    await db.collection(RESTORE_PREFIX + batchName).insertMany(batch, { ordered: true });
    documents += batch.length;
    batch = [];
  };

  try {
    for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
      lineNumber += 1;
      const text = next.value.trim();
      if (!text) continue;
      let line: BackupLine;
      try {
        line = EJSON.parse(text, { relaxed: false }) as BackupLine;
      } catch {
        throw invalidLine(lineNumber);
      }
      if (typeof line.c !== 'string' || !line.c || !line.d || typeof line.d !== 'object') {
        throw invalidLine(lineNumber);
      }
      if (!isBackedUp(line.c)) continue;
      if (line.c !== batchName || batch.length >= INSERT_BATCH_SIZE) {
        await flush();
        batchName = line.c;
      }
      imported.add(line.c);
      batch.push(line.d);
    }
    await flush();
    for (const name of imported) {
      await copyIndexes(name, RESTORE_PREFIX + name);
    }
  } catch (error) {
    await dropRestoreCollections().catch(() => undefined);
    throw error;
  }

  for (const name of imported) {
    await db.renameCollection(RESTORE_PREFIX + name, name, { dropTarget: true });
  }
  for (const name of await backupCollectionNames()) {
    if (!imported.has(name)) await db.collection(name).deleteMany({});
  }

  return { collections: imported.size, documents };
}
