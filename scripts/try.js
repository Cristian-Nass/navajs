// Makes try-app/ with the create command, using the navajs in this repo instead of npm.
// npm run try            one page
// npm run try router     several pages
// npm run try ts         with TypeScript
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = `${root}/try-app`;
rmSync(app, { recursive: true, force: true });
execFileSync(process.execPath, [`${root}/packages/create-navajs/index.js`, 'try-app', ...process.argv.slice(2)], { cwd: root, stdio: 'ignore' });
const file = `${app}/package.json`;
writeFileSync(file, readFileSync(file, 'utf8').replace('"^0.1.0"', '"file:../packages/navajs"'));
execSync('npm install', { cwd: app, stdio: 'inherit' });
execSync('npm run dev', { cwd: app, stdio: 'inherit' });
