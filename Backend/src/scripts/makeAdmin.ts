/**
 * Give a user the admin role, for example to use the backup buttons in the admin panel.
 *
 * Usage: npm run make-admin -- <username>
 */

import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(scriptDirectory, '../../.env') });

async function main() {
  const { closeDB, connectDB } = await import('../db.js');
  const { default: User } = await import('../models/user.model.js');
  const { userRoles } = await import('../types.js');
  const username = process.argv[2];
  if (!username) {
    console.error('Usage: make-admin <username>');
    process.exitCode = 1;
    return;
  }

  await connectDB();
  try {
    const user = await User.findOneAndUpdate(
      { username },
      { $addToSet: { roles: userRoles.admin } },
      { new: true }
    );
    if (!user) {
      console.error(`No user is named "${username}"`);
      process.exitCode = 1;
      return;
    }
    console.log(`${user.username} is now an admin`);
  } finally {
    await closeDB();
  }
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
