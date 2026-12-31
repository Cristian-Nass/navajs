import assert from 'node:assert';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as runtime from 'navajs';
import { compile } from 'navajs/compiler';

const { window } = new JSDOM('<div id="app"></div>');
globalThis.document = window.document;
globalThis.MutationObserver = window.MutationObserver;
const app = document.getElementById('app');
const tick = () => new Promise(r => setTimeout(r, 5));
const fire = (e, type) => e.dispatchEvent(new window.Event(type, { bubbles: true }));
const text = () => app.querySelector('p').textContent;
const run = src => { const r = compile(src); return runtime.mount(new Function('$', `${r.code}\nreturn ${r.main}`)(runtime), app); };

test('radio buttons choose one value', async () => {
  const stop = run(`component A { state size = 2 view {
    each {[1, 2, 3]} as n { input type="radio" name="s" value={n} bind={size} }
    input bind={other} type="radio" name="t" value="b"
    button onclick={size = 1} "one" p "{size} {typeof size} {other}" } state other = "a" }`);
  const r = [...app.querySelectorAll('input')];
  assert.deepEqual(r.map(x => x.checked), [false, true, false, false]);
  r[2].click(); r[3].click(); await tick(); assert.equal(text(), '3 number b');
  app.querySelector('button').click(); await tick(); assert.deepEqual(r.map(x => x.checked), [true, false, false, true]);
  assert.deepEqual(r.slice(0, 3).map(x => x.value), ['1', '2', '3']);
  stop();
});

test('checkboxes: true or false, or a list', async () => {
  const stop = run(`component A { state on = false state tags = ["b"] view {
    input type="checkbox" bind={on} input type="checkbox" value="a" bind={tags} input type="checkbox" value="b" bind={tags}
    p "{on} {tags.join()}" } }`);
  const [on, a, b] = app.querySelectorAll('input');
  assert.deepEqual([on.checked, a.checked, b.checked], [false, false, true]);
  on.click(); a.click(); await tick(); assert.equal(text(), 'true b,a');
  b.click(); await tick(); assert.equal(text(), 'true a'); stop();
});

test('select: one, several, objects, and options that arrive later', async () => {
  let stop = run(`component A { state one = "b" state many = ["a"] state who = null state people = [{ n: "x" }, { n: "y" }] state late = [] state pick = "z"
    fn arrive() { late = ["y", "z"] }
    view {
      select bind={one} { option value="a" "A" option value="b" "B" }
      select multiple={true} bind={many} { option value="a" "A" option value="b" "B" }
      select bind={who} { each {people} as q { option value={q} "{q.n}" } }
      select bind={pick} { each {late} as x { option value={x} "{x}" } }
      button onclick={arrive} "x"
      p "{one} {many.join()} {Array.isArray(many)} {who ? who.n : "-"} {who === people[1]}" } }`);
  const [one, many, who, pick] = app.querySelectorAll('select');
  assert.equal(one.value, 'b'); assert.equal(who.selectedIndex, -1);
  one.value = 'a'; fire(one, 'change'); many.options[1].selected = true; fire(many, 'change'); who.selectedIndex = 1; fire(who, 'change');
  await tick(); assert.equal(text(), 'a a,b true y true');
  app.querySelector('button').click(); await tick(); await tick(); assert.equal(pick.value, 'z'); stop();
});

test('numbers: empty is null', async () => {
  const stop = run('component A { state n = 5 view { input type="number" bind={n} button onclick={n = 7} "x" p "{n} {n === null}" } }');
  const e = app.querySelector('input'); assert.equal(e.value, '5');
  e.value = ''; fire(e, 'input'); await tick(); assert.equal(text(), 'null true'); assert.equal(e.value, '');
  e.value = '2.5'; fire(e, 'input'); await tick(); assert.equal(text(), '2.5 false');
  app.querySelector('button').click(); await tick(); assert.equal(e.value, '7'); stop();
});

test('each with else', async () => {
  const stop = run(`component A { state l = [] view { button onclick={l.push(1)} "+" button onclick={l = []} "-"
    div { each {l} as x { b "{x}" } else { i "none" } u "after" } } }`);
  const [add, clear] = app.querySelectorAll('button'), div = () => app.querySelector('div').textContent;
  assert.equal(div(), 'noneafter'); add.click(); add.click(); await tick(); assert.equal(div(), '11after');
  clear.click(); await tick(); assert.equal(div(), 'noneafter'); stop();
  assert.throws(() => compile('component A { view { p "x" else { p "y" } } }'), /must come right after/);
});
