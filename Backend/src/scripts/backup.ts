/**
 * Export or import a full backup file.
 *
 * Export: npm run backup:export -- nihongotracker-backup.jsonl.gz
 * Import: npm run backup:import -- nihongotracker-backup.jsonl.gz --yes
 *
 * An import replaces all data. Export a backup of the current data first.
 */

import dotenv from 'dotenv';
import { createReadStream, createWriteStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(scriptDirectory, '../../.env') });

async function main() {
  const { closeDB, connectDB } = await import('../db.js');
  const { exportBackup, importBackup } = await import('../services/backup.service.js');
  const [command, file, ...flags] = process.argv.slice(2);
  if ((command !== 'export' && command !== 'import') || !file) {
    console.error('Usage: backup export <file> | backup import <file> --yes');
    process.exitCode = 1;
    return;
  }
  if (command === 'import' && !flags.includes('--yes')) {
    console.error('An import replaces all data. Run the command again with --yes.');
    process.exitCode = 1;
    return;
  }

  await connectDB();
  try {
    const summary =
      command === 'export'
        ? await exportBackup(createWriteStream(file))
        : await importBackup(createReadStream(file));
    const verb = command === 'export' ? 'Exported' : 'Imported';
    console.log(
      `${verb} ${summary.documents} documents in ${summary.collections} collections and ${summary.files} uploaded files (${file})`
    );
  } finally {
    await closeDB();
  }
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
