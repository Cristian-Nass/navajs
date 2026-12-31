import assert from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { compile } from 'navajs/compiler';
import { findPages } from '../packages/navajs/pages.js';

const app = files => {
  const root = mkdtempSync(join(tmpdir(), 'nava-'));
  for (const f of files) { const p = join(root, 'src/pages', f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, ''); }
  return root;
};

test('files become pages, exact names first', () => {
  const { pages, missing } = findPages(app(['index.nava', 'about.nava', 'layout.nava', '404.nava', 'Card.nava', 'notes.txt', 'product/[id].nava', 'product/new.nava', 'product/layout.nava', '[...rest].nava', 'shop/index.nava']));
  assert.deepEqual(pages.map(p => p.route), ['/', '/about', '/product/new', '/product/[id]', '/shop', '/[...rest]']);
  assert.deepEqual(pages[3].layouts, ['/src/pages/layout.nava', '/src/pages/product/layout.nava']);
  assert.equal(missing.file, '/src/pages/404.nava');
  assert.equal(findPages(tmpdir() + '/no-such-app'), null);
  assert.throws(() => findPages(app(['about.nava', 'about/index.nava'])), /are both the page \/about/);
  assert.throws(() => findPages(app(['p/[id].nava', 'p/[name].nava'])), /are both the page/);
});

test('links are checked against the pages', () => {
  const routes = ['/', '/about', '/product/[id]', '/docs/[...rest]'];
  const link = (html, more) => compile(`component A(p) { view { ${html} } }`, { routes, ...more }).code;
  for (const good of ['a href="/" "x"', 'a href="/about/" "x"', 'a href="/about?x=1#y" "x"', 'a href="/product/{p.id}" "x"', 'a href="/{p}" "x"', 'a href="/docs/a/b" "x"', 'a href="https://x.se/y" "x"', 'a href="//x.se" "x"', 'a href="#top" "x"', 'a href={p} "x"', 'a href="/file.pdf" "x"', 'a href="/api" rel="external" "x"', 'form action="/save" method="post" { }', 'form action="/about" { }']) link(good);
  for (const bad of ['a href="/abuot" "x"', 'a href="/product" "x"', 'a href="/product/1/2" "x"', 'a href="/docs" "x"', 'a href="/shop/{p.id}" "x"', 'form action="/serach" { }']) assert.throws(() => link(bad), /There is no page/, bad);
  compile('component A { view { a href="/abuot" "x" } }'); // no pages, no check
  assert.match(link('a href="/about" "x"', { base: '/app/' }), /"\/app\/about"/);
  assert.match(link('a href="/product/{p.id}" "x"', { base: '/app/' }), /`\/app\/product\//);
});

test('the address can be read but not assigned', () => {
  const use = body => compile(`import { path, query, go } from "navajs/router"\ncomponent A { ${body} }`).code;
  assert.match(use('view { p "{path} {query.page}" button onclick={go("/x")} "x" }'), /path\.value/);
  assert.throws(() => use('view { button onclick={path = "/x"} "x" }'), /belongs to navajs\/router/);
  assert.match(compile('component A(n) { view { title "Item {n}" h1 "x" } }').code, /\$\.title\(\(\) =>/);
});
