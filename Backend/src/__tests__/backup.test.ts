import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import mongoose from 'mongoose';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  exportBackup,
  importBackup,
} from '../services/backup.service.js';

type Doc = Record<string, unknown>;
interface IndexSpec {
  name: string;
  key: Record<string, number>;
  unique?: boolean;
  v?: number;
}

/** Keeps collections in memory with the few driver calls that the backup uses. */
class FakeDb {
  data = new Map<string, Doc[]>();

  indexSpecs = new Map<string, IndexSpec[]>();

  constructor(initial: Record<string, Doc[]> = {}) {
    for (const [name, docs] of Object.entries(initial)) this.data.set(name, [...docs]);
  }

  listCollections(filter: { name?: string } = {}) {
    const names = [...this.data.keys()].filter((name) => !filter.name || name === filter.name);
    return { toArray: async () => names.map((name) => ({ name })) };
  }

  collection(name: string) {
    const docs = () => {
      if (!this.data.has(name)) this.data.set(name, []);
      return this.data.get(name)!;
    };
    return {
      find: () => Readable.from(docs().map((doc) => ({ ...doc }))),
      deleteMany: async () => {
        docs().length = 0;
      },
      insertMany: async (items: Doc[]) => {
        docs().push(...items);
      },
      indexes: async () => [
        { v: 2, key: { _id: 1 }, name: '_id_' },
        ...(this.indexSpecs.get(name) ?? []),
      ],
      createIndexes: async (specs: IndexSpec[]) => {
        this.indexSpecs.set(name, [...(this.indexSpecs.get(name) ?? []), ...specs]);
      },
      drop: async () => {
        this.data.delete(name);
        this.indexSpecs.delete(name);
      },
    };
  }

  async renameCollection(from: string, to: string) {
    this.data.set(to, this.data.get(from) ?? []);
    this.indexSpecs.set(to, this.indexSpecs.get(from) ?? []);
    this.data.delete(from);
    this.indexSpecs.delete(from);
  }
}

const connection = mongoose.connection as unknown as { db: unknown };
const originalDb = connection.db;

function useDb(db: FakeDb) {
  connection.db = db;
}

let tempDir = '';
let uploadsDir = '';

beforeEach(() => {
  tempDir = mkdtempSync(path.join(tmpdir(), 'nt-backup-'));
  uploadsDir = path.join(tempDir, 'uploads');
});

afterEach(() => {
  connection.db = originalDb;
  rmSync(tempDir, { recursive: true, force: true });
});

async function exportToBuffer(db: FakeDb, directory: string | null = null) {
  useDb(db);
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on('data', (chunk: Buffer) => chunks.push(chunk));
  const summary = await exportBackup(output, { uploadsDir: directory });
  return { file: Buffer.concat(chunks), summary };
}

const userId = new mongoose.Types.ObjectId();
const createdAt = new Date('2026-01-02T03:04:05.000Z');

function sourceDb() {
  return new FakeDb({
    users: [{ _id: userId, username: 'kana', createdAt, stats: { userXp: 1234 } }],
    logs: [
      { _id: new mongoose.Types.ObjectId(), user: userId, type: 'anime', episodes: 3 },
      { _id: new mongoose.Types.ObjectId(), user: userId, type: 'reading', chars: 5000 },
    ],
    mobilesessions: [{ _id: new mongoose.Types.ObjectId(), user: userId }],
  });
}

describe('backup export', () => {
  it('writes a gzip file with a header and every collection except caches', async () => {
    const { file, summary } = await exportToBuffer(sourceDb());
    const lines = gunzipSync(file).toString('utf8').trim().split('\n');

    expect(JSON.parse(lines[0])).toMatchObject({ format: BACKUP_FORMAT, version: 1 });
    expect(summary).toEqual({ collections: 2, documents: 3, files: 0 });
    expect(lines).toHaveLength(4);
    expect(lines.some((line) => line.includes('mobilesessions'))).toBe(false);
  });
});

describe('backup import', () => {
  it('restores documents with their types and replaces the current data', async () => {
    const { file } = await exportToBuffer(sourceDb());
    const target = new FakeDb({
      users: [{ _id: new mongoose.Types.ObjectId(), username: 'old' }],
      logs: [],
      follows: [{ _id: new mongoose.Types.ObjectId() }],
      mobilesessions: [{ _id: new mongoose.Types.ObjectId() }],
    });
    target.indexSpecs.set('users', [{ v: 2, name: 'username_1', key: { username: 1 }, unique: true }]);
    useDb(target);

    const summary = await importBackup(Readable.from([file]), { uploadsDir: null });

    expect(summary).toEqual({ collections: 2, documents: 3, files: 0 });
    const [user] = target.data.get('users')!;
    expect(user.username).toBe('kana');
    expect(user._id).toBeInstanceOf(mongoose.Types.ObjectId);
    expect((user._id as mongoose.Types.ObjectId).equals(userId)).toBe(true);
    expect(user.createdAt).toEqual(createdAt);
    expect(target.data.get('logs')).toHaveLength(2);
    expect(target.data.get('follows')).toHaveLength(0);
    expect(target.data.get('mobilesessions')).toHaveLength(1);
    expect(target.indexSpecs.get('users')).toEqual([
      { name: 'username_1', key: { username: 1 }, unique: true },
    ]);
    expect([...target.data.keys()].some((name) => name.startsWith('backup_restore.'))).toBe(false);
  });

  it('accepts a file that is not compressed', async () => {
    const { file } = await exportToBuffer(sourceDb());
    const target = new FakeDb();
    useDb(target);

    await importBackup(Readable.from([gunzipSync(file)]), { uploadsDir: null });

    expect(target.data.get('logs')).toHaveLength(2);
  });

  it('rejects a file that is not a backup and keeps the data', async () => {
    const target = new FakeDb({ users: [{ _id: userId, username: 'kana' }] });
    useDb(target);

    await expect(
      importBackup(Readable.from([Buffer.from('date,type\n')]), { uploadsDir: null })
    ).rejects.toThrow(
      'not a NihongoTracker backup'
    );
    expect(target.data.get('users')).toHaveLength(1);
  });

  it('keeps the data when a line is not valid', async () => {
    const header = JSON.stringify({ format: BACKUP_FORMAT, version: 1, createdAt: '' });
    const target = new FakeDb({ users: [{ _id: userId, username: 'kana' }] });
    useDb(target);

    await expect(
      importBackup(Readable.from([Buffer.from(`${header}\n{"c":"users","d":{}}\nnot json\n`)]), {
        uploadsDir,
      })
    ).rejects.toThrow('Line 3');
    expect(target.data.get('users')).toEqual([{ _id: userId, username: 'kana' }]);
    expect([...target.data.keys()]).toEqual(['users']);
  });

  it('restores uploaded files and keeps other files', async () => {
    const source = path.join(tempDir, 'source');
    mkdirSync(path.join(source, 'avatars'), { recursive: true });
    writeFileSync(path.join(source, 'avatars', 'a.png'), Buffer.from([1, 2, 3]));
    const { file, summary } = await exportToBuffer(sourceDb(), source);
    expect(summary.files).toBe(1);

    mkdirSync(uploadsDir, { recursive: true });
    writeFileSync(path.join(uploadsDir, 'other.png'), 'x');
    useDb(new FakeDb());
    const imported = await importBackup(Readable.from([file]), { uploadsDir });

    expect(imported.files).toBe(1);
    expect([...readFileSync(path.join(uploadsDir, 'avatars', 'a.png'))]).toEqual([1, 2, 3]);
    expect(existsSync(path.join(uploadsDir, 'other.png'))).toBe(true);
    expect(existsSync(`${uploadsDir}.restore`)).toBe(false);
  });

  it('rejects a file path outside the upload folder and writes no files', async () => {
    const header = JSON.stringify({ format: BACKUP_FORMAT, version: 1, createdAt: '' });
    useDb(new FakeDb());
    const content = `${header}\n{"f":"ok.png","b":"AQ=="}\n{"f":"../evil.png","b":"AQ=="}\n`;

    await expect(
      importBackup(Readable.from([Buffer.from(content)]), { uploadsDir })
    ).rejects.toThrow('Line 3');
    expect(existsSync(path.join(tempDir, 'evil.png'))).toBe(false);
    expect(existsSync(uploadsDir)).toBe(false);
    expect(existsSync(`${uploadsDir}.restore`)).toBe(false);
  });
});
