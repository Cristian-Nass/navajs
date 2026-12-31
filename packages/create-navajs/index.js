#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const stop = message => { console.error(`\n  ${message}\n`); process.exit(1); };

async function askName() {
  if (!process.stdin.isTTY) return 'nava-app';
  const io = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await io.question('  Project name (nava-app): ');
  io.close();
  return answer.trim() || 'nava-app';
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('\n  Usage: npm create navajs@latest <folder>\n');
  process.exit(0);
}

const folder = args.find(a => !a.startsWith('-')) || await askName();
const target = resolve(folder);
if (existsSync(target) && readdirSync(target).some(f => f !== '.git')) stop(`"${folder}" already exists and is not empty. Choose another name.`);

const name = basename(target).toLowerCase().replace(/[^a-z0-9._~-]+/g, '-').replace(/^[._-]+|-+$/g, '') || 'nava-app';

mkdirSync(target, { recursive: true });
cpSync(fileURLToPath(new URL('./template', import.meta.url)), target, { recursive: true });
// npm leaves .gitignore out of packages, so it travels under another name.
renameSync(join(target, '_gitignore'), join(target, '.gitignore'));
for (const file of ['package.json', 'index.html', 'README.md']) {
  const path = join(target, file);
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll('{{name}}', name));
}

const tool = /^(pnpm|yarn|bun)/.exec(process.env.npm_config_user_agent || '')?.[1] || 'npm';
const where = relative(process.cwd(), target);
console.log(`\n  Your Nava app is ready.\n\n  Next:\n${where ? `    cd ${/\s/.test(where) ? `"${where}"` : where}\n` : ''}    ${tool} install\n    ${tool} run dev\n`);
