import assert from 'node:assert';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as runtime from 'navajs';
import { compile } from 'navajs/compiler';
import { scopeCss } from '../packages/navajs/styles.js';

const { window } = new JSDOM('<div id="app"></div>');
globalThis.document = window.document;
const app = document.getElementById('app');
const tick = () => new Promise(r => setTimeout(r, 5));
const run = src => { const r = compile(src, { loose: true }); return runtime.mount(new Function('$', `${r.code}\nreturn ${r.main}`)(runtime), app); };
const click = t => [...app.querySelectorAll('button')].find(b => b.textContent === t).click();

test('connect without cleanup, unless something must be stopped', async () => {
  const stop = run('component A { state box = null state n = 0 connect { box?.focus(); globalThis.RUNS = (globalThis.RUNS || 0) + 1 } view { input ref={box} button onclick={n += 1} "+" } }');
  await tick(); assert.equal(document.activeElement, app.querySelector('input'));
  const runs = globalThis.RUNS; click('+'); await tick(); assert.equal(globalThis.RUNS, runs, 'not again for other values'); stop();
  const c = body => compile(`component A { state n = 0 fn f() { } connect { ${body} } view { p "{n}" } }`);
  for (const good of ['document.title = "x"', 'setTimeout(f, 10)', 'addEventListener("load", f, { once: true })', 'addEventListener("load", f, { signal: n })', 'setInterval(f, 1); cleanup { }']) c(good);
  for (const [bad, what] of [['setInterval(f, 1)', 'setInterval'], ['window.addEventListener("x", f)', 'addEventListener'], ['store.subscribe(f)', 'subscribe'], ['const s = new WebSocket("x"); s.send(1)', 'new WebSocket'], ['if (n) { new ResizeObserver(f).observe(x) }', 'observe']])
    assert.throws(() => c(bad), e => e.message.includes('`' + what + '` keeps going') && e.message.includes('cleanup'), bad);
  assert.throws(() => c('n += 1'), /Infinite loop/);
});

test('each with an index that follows the item', async () => {
  const stop = run(`component A { state l = ["a", "b", "c"] state log = "" view {
    button onclick={l.reverse()} "turn" button onclick={l.shift()} "drop"
    ul { each {l} as x, i { li class={i === 0 ? "first" : ""} { "{i + 1}{x} " button onclick={log = x + i} "see {x}" each {[1]} as i { b "{i}" } } } }
    p "{log}" } }`);
  const rows = () => [...app.querySelectorAll('li')].map(x => x.firstChild.textContent.trim() + (x.className ? '*' : '')).join(' ');
  const text = () => [...app.querySelectorAll('li')].map(x => x.childNodes[0].data + x.className).join('');
  assert.equal(text(), '1a first2b 3c '); const c = app.querySelectorAll('li')[2];
  click('turn'); await tick(); assert.equal(text(), '1c first2b 3a '); assert.equal(app.querySelectorAll('li')[0], c, 'moved, not made again');
  click('see a'); await tick(); assert.equal(app.querySelector('p').textContent, 'a2');
  click('drop'); await tick(); assert.equal(text(), '1b first2a '); assert.equal(app.querySelector('b').textContent, '1', 'an inner i is its own'); stop();
  assert.throws(() => compile('component A { view { each {[1]} as x, i { button onclick={i = 2} "x" } } }'), /place in the list/);
  assert.throws(() => compile('component A { view { each {[1]} as x, x { p "x" } } }'), /different names/);
  compile('component A { state l = [] fn go(i) { } view { each {l} as x, i { button onclick={go(i)} "{i}" p title={JSON.stringify({ i })} "x" } else { p "none" } } }');
});

test('css is limited to its file', () => {
  const s = css => scopeCss(css, 'm').replace(/\s+/g, ' ').trim();
  for (const [from, to] of [
    ['h1 { color: red }', 'h1[m] { color: red }'],
    ['.a, .b > i:hover { x: y }', '.a[m], .b > i[m]:hover { x: y }'],
    ['a::before{content:"}{,"}', 'a[m]::before{content:"}{,"}'],
    ['ul li:nth-child(2n + 1) a { x: y }', 'ul li:nth-child(2n + 1) a[m] { x: y }'],
    ['input[type="a b"]:focus { x: y }', 'input[type="a b"][m]:focus { x: y }'],
    [':is(h1, h2) { x: y }', '[m]:is(h1, h2) { x: y }'],
    ['@media (width < 400px) { p { x: y } }', '@media (width < 400px) { p[m] { x: y } }'],
    ['@keyframes go { from { x: y } 50% { x: z } }', '@keyframes go { from { x: y } 50% { x: z } }'],
    ['@font-face { font-family: X; src: url(a;b) }', '@font-face { font-family: X; src: url(a;b) }'],
    ['.c { color: red; h2 { x: y } &:hover { x: z } @media print { b { x: y } } }', '.c[m] { color: red; h2[m] { x: y } &[m]:hover { x: z } @media print { b[m] { x: y } } }'],
    ['@import "x.css"; p { x: y }', '@import "x.css"; p[m] { x: y }'],
    ['/* h1 { */ p { x: y }', '/* h1 { */ p[m] { x: y }'],
    [':global(body) .a { x: y } .b :global(.ext) { x: y }', 'body .a[m] { x: y } .b .ext { x: y }'],
    ['* { x: y }', '*[m] { x: y }']]) assert.equal(s(from), to);
  assert.throws(() => s('body { x: y }'), /is not inside this file/);
  assert.throws(() => s('p { x: y } }'), /too many/);
});

test('style in a file', () => {
  const src = 'export component A { view { h1 "x" B { i "mine" } svg { path d="M0 0" } } }\ncomponent B { view { b class="k" "y" children } }\nstyle {\n  h1 { color: rgb(1, 2, 3); } /* } */\n  .k { color: red }\n}';
  const r = compile(src, { id: 'src/A.nava' });
  const mark = /\[(n-\w+)\]/.exec(r.css)[1];
  assert.match(r.code, new RegExp(`"h1", \\{ "${mark}": "" \\}`)); assert.equal(r.code.split(`"${mark}"`).length, 6);
  assert.equal(compile(src, { id: 'src/A.nava' }).css, r.css); assert.notEqual(compile(src, { id: 'src/B.nava' }).css, r.css);
  assert.equal(compile('component A { view { p "x" } }').css, null);
  const shared = 'import { user } from "./s.nava"\nimport Card from "./Card.nava"\ncomponent A { view { Card "x" when user { pending { } failed e { } ready { p "{user}" } } } }\nstyle { p { x: y } }';
  assert.match(compile(shared, { id: 'a', only: 'css' }).css, /p\[n-/); // without the kinds of the import
  assert.throws(() => compile('style { p { x: y } }'), /Nothing in this file is exported/);
  const stop = run(src); assert.equal(window.getComputedStyle(app.querySelector('h1')).color, 'rgb(1, 2, 3)'); stop();
  assert.throws(() => compile('component A { view { p "x" } style { p { } } }'), /outside the component/);
  assert.throws(() => compile('component A { view { p "x" } } style { p { }'), /never closed/);
  assert.throws(() => compile('component A { view { p "x" } } style { } style { }'), /one `style` block/);
  assert.throws(() => compile('component A { view { p "x" } }\nstyle { html { } }'), e => e.pos > 30);
});
