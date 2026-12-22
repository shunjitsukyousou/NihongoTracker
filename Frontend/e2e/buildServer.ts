import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { FRONTEND, SERVER } from './paths';

/** Runs once before all tests. */
export default function buildServer() {
  if (!existsSync(`${FRONTEND}/index.html`))
    throw new Error('Frontend/dist is missing. Use `npm run test:browser`, which builds it.');
  execFileSync('cargo', ['build', '--locked'], { cwd: SERVER, stdio: 'inherit' });
}
