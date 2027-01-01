import assert from 'node:assert';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as runtime from 'navajs';
import { compile } from 'navajs/compiler';

const { window } = new JSDOM('<div id="app"></div>');
globalThis.document = window.document;
const app = document.getElementById('app');
const wait = (ms = 5) => new Promise(r => setTimeout(r, ms));
let reported = [];
globalThis.reportError = e => reported.push(e.message);
console.error = () => {};
const run = src => { reported = []; const r = compile(src, { loose: true }); return runtime.mount(new Function('$', `${r.code}\nreturn ${r.main}`)(runtime), app); };
const click = t => [...app.querySelectorAll('button')].find(b => b.textContent === t).click();
const seen = () => app.textContent;

test('a component that crashes at the start is left out', async () => {
  const stop = run(`component Bad { state o = null view { p "{o.x}" } }
    component App { state n = 1 view { h1 "ok{n}" Bad button onclick={n += 1} "+" } }`);
  assert.equal(seen(), 'ok1+'); assert.equal(reported.length, 1);
  click('+'); await wait(); assert.equal(seen(), 'ok2+'); stop();
});

test('a crash later keeps the last good text, and it recovers', async () => {
  const stop = run(`component App { state o = { x: 1 } state n = 1 derived twice = o.x * 2 view {
    button onclick={(o = null, n += 1)} "break" button onclick={o = { x: 5 }} "fix" p "{o.x}/{twice}/{n}" i "{n}" b "{twice}" } }`);
  click('break'); await wait(); assert.equal(app.querySelector('i').textContent, '2', 'the rest is updated'); assert.ok(reported.length >= 1);
  click('fix'); await wait(); assert.equal(app.querySelector('p').textContent, '5/10/2'); assert.equal(app.querySelector('b').textContent, '10'); stop();
});

test('errors in watch, connect and cleanup do not stop the component', async () => {
  const stop = run(`component App { state n = 1 watch n { throw new Error("w") }
    connect { throw new Error("c"); cleanup { } } connect { const x = n; cleanup { throw new Error("d") } }
    view { button onclick={n += 1} "+" p "{n}" } }`);
  click('+'); await wait(); assert.equal(app.querySelector('p').textContent, '2'); assert.deepEqual(reported, ['c', 'd', 'w'].sort((a, b) => reported.indexOf(a) - reported.indexOf(b))); stop();
});

test('try shows a message, at the start and later, and can try again', async () => {
  const stop = run(`component Chart(data) { connect { LOG.push("+"); cleanup { LOG.push("-") } } view { p "sum {data.list.length}" } }
    component App { state data = null state n = 0 view {
      button onclick={data = { list: [1, 2] }} "good" button onclick={data = {}} "bad" button onclick={n += 1} "n{n}"
      try { h2 "Chart" Chart data={data} } failed e, again { em "{e.message ? "broken" : "?"}" button onclick={again} "again" }
      i "end" } }`.replace('LOG', 'globalThis.LOG').replace('LOG.push("-")', 'globalThis.LOG.push("-")'));
  await wait(); assert.ok(app.querySelector('em')); assert.ok(!app.querySelector('h2')); assert.equal(app.querySelector('i').textContent, 'end');
  click('again'); await wait(); assert.ok(app.querySelector('em'), 'still broken');
  click('good'); click('again'); await wait(); assert.equal(app.querySelector('p').textContent, 'sum 2'); assert.ok(!app.querySelector('em'));
  click('bad'); await wait(); assert.ok(app.querySelector('em'), 'breaks later'); assert.ok(!app.querySelector('p'));
  click('n0'); await wait(); assert.match(seen(), /n1/);
  assert.equal(globalThis.LOG.filter(x => x === '+').length, globalThis.LOG.filter(x => x === '-').length, 'everything is cleaned up');
  assert.deepEqual(reported, []); stop();
});
globalThis.LOG = [];

test('try nests, needs failed, and checks its content', async () => {
  const stop = run(`component Bad { view { p "{null.x}" } } component App { view { try { try { Bad } failed e { b "inner" Bad } } failed { b "outer" } } }`);
  await wait(); await wait(); assert.equal(seen(), 'outer'); stop();
  assert.throws(() => compile('component A { view { try { p "x" } } }'), /needs a `failed/);
  assert.throws(() => compile('component A { state n = 1 view { try { p "{n++}" } failed e { p "x" } } }'), /only computes/);
});

const users = (ms, extra = '') => `component App { state id = 1 load user = get(id) state renders = 0
  fn get(n) { await new Promise(r => setTimeout(r, ${ms})); if (n === 9) throw new Error("no 9"); globalThis.N = (globalThis.N || 0) + 1; return { name: "u" + n, n: globalThis.N } }
  view { button onclick={id = 2} "two" button onclick={id = 9} "nine" button onclick={reload(user)} "again" ${extra}
    div { when user { pending { "wait" } failed e { "{e.message}" } ready { span "{user.name}" input } } } } }`;
const box = () => app.querySelector('div').textContent;

test('quick answers replace the old content without a flicker', async () => {
  const stop = run(users(20)); const all = []; const o = new window.MutationObserver(() => all.push(box())); o.observe(app.querySelector('div'), { childList: true, characterData: true, subtree: true });
  assert.equal(box(), 'wait'); await wait(40); assert.equal(box(), 'u1');
  const input = app.querySelector('input'); all.length = 0;
  click('two'); await wait(2); assert.equal(box(), 'u1', 'the old one stays'); await wait(40); assert.equal(box(), 'u2');
  assert.ok(!all.includes('wait') && !all.includes(''), all.join()); assert.notEqual(app.querySelector('input'), input, 'new question, new content');
  const next = app.querySelector('input'), before = globalThis.N; click('again'); await wait(2); assert.equal(box(), 'u2'); await wait(40);
  assert.ok(globalThis.N > before); assert.equal(app.querySelector('input'), next, 'same question, same content');
  click('nine'); await wait(40); assert.equal(box(), 'no 9'); click('again'); await wait(2); assert.equal(box(), 'wait'); stop();
});

test('slow answers show pending after a while', async () => {
  const stop = run(users(600)); await wait(640); assert.equal(box(), 'u1');
  click('two'); await wait(300); assert.equal(box(), 'u1'); await wait(150); assert.equal(box(), 'wait'); await wait(250); assert.equal(box(), 'u2');
  click('again'); await wait(500); assert.equal(box(), 'u2', 'no pending when asking for the same again'); stop();
});
