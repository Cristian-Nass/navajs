#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const stop = message => { console.error(`\n  ${message}\n`); process.exit(1); };

async function ask(question, otherwise) {
  if (!process.stdin.isTTY) return otherwise;
  const io = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await io.question(`  ${question} `);
  io.close();
  return answer.trim() || otherwise;
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('\n  Usage: npm create navajs@latest <folder> [router]\n\n  Add the word router for an app with several pages.\n');
  process.exit(0);
}

const words = args.filter(a => !a.startsWith('-'));
const folder = words[0] || await ask('Project name (nava-app):', 'nava-app');
const target = resolve(folder);
if (existsSync(target) && readdirSync(target).some(f => f !== '.git')) stop(`"${folder}" already exists and is not empty. Choose another name.`);

const name = basename(target).toLowerCase().replace(/[^a-z0-9._~-]+/g, '-').replace(/^[._-]+|-+$/g, '') || 'nava-app';

const router = words.includes('router', 1) || args.includes('--router') || (words.length < 2 && /^y/i.test(await ask('Several pages, with a router? (y/N)', 'n')));

mkdirSync(target, { recursive: true });
cpSync(fileURLToPath(new URL('./template', import.meta.url)), target, { recursive: true });
if (router) {
  rmSync(join(target, 'src/App.nava'));
  cpSync(fileURLToPath(new URL('./template-router', import.meta.url)), target, { recursive: true });
}
// npm leaves .gitignore out of packages, so it travels under another name.
renameSync(join(target, '_gitignore'), join(target, '.gitignore'));
for (const file of ['package.json', 'index.html', 'README.md']) {
  const path = join(target, file);
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll('{{name}}', name).replaceAll('{{start}}', router ? 'src/pages/' : 'src/App.nava'));
}

const tool = /^(pnpm|yarn|bun)/.exec(process.env.npm_config_user_agent || '')?.[1] || 'npm';
const where = relative(process.cwd(), target);
console.log(`\n  Your Nava app is ready.\n\n  Next:\n${where ? `    cd ${/\s/.test(where) ? `"${where}"` : where}\n` : ''}    ${tool} install\n    ${tool} run dev\n`);
