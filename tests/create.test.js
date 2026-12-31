import assert from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compile } from 'navajs/compiler';

const bin = fileURLToPath(new URL('../packages/create-navajs/index.js', import.meta.url));

test('create-navajs makes an app', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'nava-'));
  const out = execFileSync(process.execPath, [bin, 'My App'], { cwd, encoding: 'utf8' });
  assert.match(out, /cd "My App"/);
  const app = join(cwd, 'My App'), read = f => readFileSync(join(app, f), 'utf8');
  assert.equal(JSON.parse(read('package.json')).name, 'my-app');
  assert.ok(existsSync(join(app, '.gitignore')) && !existsSync(join(app, '_gitignore')));
  assert.ok(!read('index.html').includes('{{'));
  for (const f of readdirSync(join(app, 'src')).filter(f => f.endsWith('.nava'))) compile(read('src/' + f));
  execFileSync(process.execPath, [bin, 'shop', 'router'], { cwd });
  assert.ok(existsSync(join(cwd, 'shop/src/pages/product/[id].nava')) && !existsSync(join(cwd, 'shop/src/App.nava')));
  assert.equal(spawnSync(process.execPath, [bin, 'My App'], { cwd }).status, 1, 'refuses a folder with files');
});
