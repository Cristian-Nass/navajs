#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const stop = message => { console.error(`\n  ${message}\n`); process.exit(1); };

function change(file, from, to) {
  const path = join(target, file), text = readFileSync(path, 'utf8');
  if (!text.includes(from)) throw new Error(`${file} has no "${from}".`);
  writeFileSync(path, text.replace(from, () => to));
}

async function ask(question, otherwise) {
  if (!process.stdin.isTTY) return otherwise;
  const io = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await io.question(`  ${question} `);
  io.close();
  return answer.trim() || otherwise;
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('\n  Usage: npm create navajs@latest <folder> [router] [ts]\n\n  router   an app with several pages\n  ts       an app with TypeScript\n');
  process.exit(0);
}

const words = args.filter(a => !a.startsWith('-'));
// my-app router ts, or my-app --router --ts
const chosen = [...words.slice(1), ...args.filter(a => a.startsWith('-')).map(a => a.replace(/^-+/, ''))].map(a => a === 'typescript' ? 'ts' : a);
const unknown = chosen.find(a => !/^(router|ts)$/.test(a));
if (unknown) stop(`"${unknown}" is not an option. You can add "router" and "ts" after the folder name.`);
const folder = words[0] || await ask('Project name (nava-app):', 'nava-app');
const target = resolve(folder);
if (existsSync(target) && readdirSync(target).some(f => f !== '.git')) stop(`"${folder}" already exists and is not empty. Choose another name.`);

const name = basename(target).toLowerCase().replace(/[^a-z0-9._~-]+/g, '-').replace(/^[._-]+|-+$/g, '') || 'nava-app';

// Questions only for someone who chose nothing.
const yes = async (option, question) => chosen.length ? chosen.includes(option) : /^y/i.test(await ask(question, 'n'));
const router = await yes('router', 'Several pages, with a router? (y/N)');
const typescript = await yes('ts', 'TypeScript? (y/N)');
const copy = template => cpSync(fileURLToPath(new URL(`./${template}`, import.meta.url)), target, { recursive: true });

mkdirSync(target, { recursive: true });
copy('template');
if (router) {
  rmSync(join(target, 'src/App.nava'));
  copy('template-router');
}
if (typescript) {
  copy('template-ts');
  if (router) { copy('template-ts-router'); rmSync(join(target, 'src/products.js')); }
  renameSync(join(target, 'src/main.js'), join(target, 'src/main.ts'));
  renameSync(join(target, 'vite.config.js'), join(target, 'vite.config.ts'));
  // The same app, with types where they help.
  change('index.html', 'src/main.js', 'src/main.ts');
  change('src/main.ts', "getElementById('app')", "getElementById('app')!");
  change('src/Counter.nava', 'Counter(start)', 'Counter(start: number)');
  if (router) {
    change('src/pages/products.nava', 'products.js', 'products.ts');
    change('src/pages/product/[id].nava', 'products.js', 'products.ts');
    change('src/pages/product/[id].nava', 'Product(id)', 'Product(id: string)');
  } else change('src/App.nava', 'state name =', 'state name: string =');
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
