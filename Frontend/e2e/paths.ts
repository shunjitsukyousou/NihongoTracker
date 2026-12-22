import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

export const FRONTEND = join(root, 'Frontend', 'dist');
export const SERVER = join(root, 'Server');
export const PROGRAM = join(
  process.env.CARGO_TARGET_DIR ?? join(SERVER, 'target'),
  'debug',
  process.platform === 'win32' ? 'nihongotracker-server.exe' : 'nihongotracker-server'
);
