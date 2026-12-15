import { NextFunction, Request, Response } from 'express';
import { exportBackup, importBackup } from '../services/backup.service.js';
import { syncAllUsers } from '../services/meilisearch/userIndex.js';
import { syncAllMedia } from '../services/meilisearch/mediaIndex.js';

export async function downloadBackup(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="nihongotracker-backup-${date}.jsonl.gz"`
  );
  try {
    await exportBackup(res);
  } catch (error) {
    if (!res.headersSent) {
      next(error);
      return;
    }
    // The download already started, so stop it. An incomplete file then fails on import.
    res.destroy(error as Error);
  }
}

export async function restoreBackup(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const summary = await importBackup(req);
    // The search index must show the restored users and media.
    Promise.all([syncAllUsers(), syncAllMedia()]).catch((error) =>
      console.error('Search index sync after backup import failed:', error)
    );
    res.status(200).json(summary);
  } catch (error) {
    next(error);
  }
}
