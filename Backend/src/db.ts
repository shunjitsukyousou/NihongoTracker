import mongoose from 'mongoose';
import { localDbProcess, startLocalDb, stopLocalDb } from './localDb.js';

export async function connectDB() {
  try {
    // Without DATABASE_URL, the server keeps its data in a local folder.
    const url = process.env.DATABASE_URL || (await startLocalDb());
    await mongoose.connect(url);
    console.log('💾 Database is connected');
  } catch (error) {
    throw new Error(`Database connection error: ${(error as Error).message}`);
  }
}

/** Closes the connection and stops the local database when this process started it. */
export async function closeDB() {
  const ownsLocalDb = localDbProcess() !== null;
  if (ownsLocalDb && mongoose.connection.readyState === 1) {
    try {
      await mongoose.connection.db?.admin().command({ shutdown: 1 });
    } catch {
      // The server closes the connection while it stops, so the command can fail.
    }
  }
  await mongoose.disconnect().catch(() => undefined);
  if (ownsLocalDb) await stopLocalDb();
}
