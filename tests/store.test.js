import assert from 'node:assert';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as runtime from 'navajs';
import { compile, readModules } from 'navajs/compiler';

const { window } = new JSDOM('<div id="app"></div>');
globalThis.document = window.document;
const app = document.getElementById('app');
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const click = t => [...app.querySelectorAll('button')].find(b => b.textContent === t).click();

// Compiles a set of files and links them, like Vite does.
async function load(files, start = './App.nava') {
  const done = {};
  async function get(path) {
    if (done[path]) return done[path];
    const src = files[path], r = compile(src, { modules: await readModules(src, async p => files[p] ?? null) });
    const names = [], values = [];
    for (const line of r.imports) {
      const [, what, from] = /import\s+(.*?)\s+from\s+["'](.*?)["']/s.exec(line), m = await get(from);
      const space = /^\*\s+as\s+(\w+)/.exec(what);
      if (space) { names.push(space[1]); values.push(m); continue; }
      const list = /\{(.*)\}/s.exec(what), main = what.replace(/\{.*\}/s, '').replace(',', '').trim();
      if (main) { names.push(main); values.push(m.default); }
      for (const x of list?.[1].split(',').map(q => q.trim()).filter(Boolean) || []) { const [a, b = a] = x.split(/\s+as\s+/); names.push(b); values.push(m[a]); }
    }
    const out = [...r.exported, ...r.shared];
    return done[path] = new Function('$', ...names, `${r.code}\nreturn { ${out.join(', ')}${r.main ? `, default: ${r.main}` : ''} };`)(runtime, ...values);
  }
  return get(start);
}
const run = async files => runtime.mount((await load(files)).default, app);
const refuses = async (files, re) => assert.rejects(load(files), e => { assert.match(e.message, re); return true; });

const cart = `
  // The cart, shared by every component.
  export state items = []
  export state open = false
  state changes = 0
  export derived total = items.reduce((sum, i) => sum + i.price, 0)
  export derived count = changes
  export fn add(item) { items.push(item) }
  export fn clear() { items = [] }
  export fn toggle() { open = !open }
  export fn pay(item) { item.paid = !item.paid }
  watch items { changes += 1 }`;

test('components share state from another file', async () => {
  const stop = await run({ './cart.nava': cart,
    './Head.nava': `import { items, total } from "./cart.nava"
      component Head { view { h1 "{items.length} for {total}" } }`,
    './App.nava': `import Head from "./Head.nava"
      import { items, add, clear, count, open, toggle, pay } from "./cart.nava"
      component App {
        derived dear = items.filter(i => i.price > 5)
        fn buy() { add({ name: "Book", price: 10 }) }
        view {
          Head
          button onclick={buy} "buy"
          button onclick={add({ name: "Pen", price: 2 })} "pen"
          button onclick={clear} "clear"
          button onclick={toggle} "toggle"
          each {items} as i { p { "{i.name} {i.paid ? "paid" : "due"}" button onclick={pay(i)} "pay {i.name}" } }
          if {open} { b "open" }
          u "{dear.length} {count}"
        }
      }` });
  const head = () => app.querySelector('h1').textContent;
  assert.equal(head(), '0 for 0');
  click('buy'); click('pen'); await tick();
  assert.equal(head(), '2 for 12'); assert.equal(app.querySelector('u').textContent, '1 1');
  click('pay Pen'); await tick(); assert.match(app.textContent, /Pen paid/);
  click('toggle'); await tick(); assert.ok(app.querySelector('b'));
  click('clear'); await tick(); assert.equal(head(), '0 for 0');
  stop();
});

test('import * as, renaming, and own names that shadow', async () => {
  const stop = await run({ './cart.nava': cart, './App.nava': `import * as cart from "./cart.nava"
      import { total as sum, add as put } from "./cart.nava"
      component App {
        state items = ["mine"]
        view {
          p "{cart.items.length} {cart.total} {sum} {items.length}"
          button onclick={put({ price: 3 })} "put"
          button onclick={cart.clear} "clear"
          button onclick={items.push("x")} "own"
        }
      }` });
  const p = () => app.querySelector('p').textContent;
  click('put'); await tick(); assert.equal(p(), '1 3 3 1');
  click('own'); await tick(); assert.equal(p(), '1 3 3 2');
  click('clear'); await tick(); assert.equal(p(), '0 0 0 2');
  stop();
});

test('shared loading, and state next to components in one file', async () => {
  const user = `export state id = 1
    export load user = get(id)
    export fn pick(n) { id = n }
    fn get(n) { await new Promise(r => setTimeout(r, 5)); if (n === 2) throw new Error("no 2"); return { name: "user" + n } }`;
  let stop = await run({ './user.nava': user, './App.nava': `import { user, pick } from "./user.nava"
      component App { view {
        button onclick={pick(2)} "two" button onclick={reload(user)} "again"
        when user { pending { p "wait" } failed e { p "{e.message}" } ready { p "{user.name}" } }
      } }` });
  const p = () => app.querySelector('p').textContent;
  assert.equal(p(), 'wait'); await tick(20); assert.equal(p(), 'user1'); click('two'); await tick(20); assert.equal(p(), 'no 2'); click('again'); await tick(); stop();
  stop = await run({ './App.nava': `state n = 1
    fn double() { n *= 2 }
    component Show { view { i "{n}" } }
    export component App { view { Show Show button onclick={double} "x2" button onclick={n += 1} "+" } }` });
  click('x2'); click('+'); await tick(); assert.equal(app.textContent, '33x2+'); stop();
});

test('only its own file may change the state', async () => {
  const from = (body, view = 'p "x"') => ({ './cart.nava': cart, './App.nava': `import { items, open, total, add } from "./cart.nava"\nimport * as cart from "./cart.nava"\ncomponent App { ${body} view { ${view} } }` });
  const no = /belongs to \.\/cart\.nava/;
  await refuses(from('fn f() { items = [] }'), no);
  await refuses(from('fn f() { items.push(1) }'), no);
  await refuses(from('fn f() { items[0].paid = true }'), no);
  await refuses(from('fn f() { open = !open }'), no);
  await refuses(from('fn f() { cart.items.push(1) }'), no);
  await refuses(from('fn f() { cart.open = true }'), no);
  await refuses(from('', 'button onclick={open = true} "x"'), no);
  await refuses(from('', 'input type="checkbox" bind={open}'), no);
  await refuses(from('', 'each {items} as i { input type="checkbox" bind={i.paid} }'), no);
  await refuses(from('derived paid = items.filter(i => i.paid)', 'each {paid} as i { button onclick={i.paid = false} "x" }'), no);
  await load(from('state items = [] fn f() { items.push(1); const open = {}; open.x = 1 }', 'each {items} as i { input bind={i.name} }'));
  await load(from('fn f(items) { items.push(1) } derived copy = [...items].sort()'));
});

test('clear errors for files that share', async () => {
  const c = s => ({ './App.nava': s });
  await refuses({ './cart.nava': cart, './App.nava': 'import { itmes } from "./cart.nava"\ncomponent App { view { p "x" } }' }, /`itmes` is not exported by/);
  await refuses({ './cart.nava': cart, './App.nava': 'import cart from "./cart.nava"\ncomponent App { view { p "x" } }' }, /no default export/);
  await refuses({ './cart.nava': cart, './App.nava': 'import * as cart from "./cart.nava"\ncomponent App { view { p "{cart.nope}" } }' }, /`nope` is not exported by/);
  await refuses(c('state n = 1'), /Nothing in this file is exported/);
  await refuses(c('export watch n { }'), /has no name/);
  await refuses(c('state n = 1 state n = 2 component A { view { p "x" } }'), /already defined/);
  await refuses(c('export state n = 1 watch n { n += 1 }'), /would loop/);
  await refuses(c('export state a = 1 export state b = 1 watch a { b = a } watch b { a = b }'), /Infinite loop: a -> b -> a/);
  await refuses(c('state a = 1 state b = 1 watch a { b = a } component A { watch b { a = b } view { p "x" } }'), /Infinite loop/);
  await refuses(c('view { p "x" }'), /allowed outside a component/);
  await refuses(c('export load u = f() fn f() { } export component A { view { p "{u.name}" } }'), /no `when u`/);
});

test('a shared load waits until something needs it', async () => {
  globalThis.CALLS = [];
  const stop = await run({
    './data.nava': 'state id = 1\nexport load list = get(id)\nexport derived size = list ? list.length : 0\nexport derived other = 5\nexport fn next() { id += 1 }\nexport fn again() { reload(list) }\nfn get(id) { CALLS.push(id); await null; return [id, id] }',
    './App.nava': `import { list, size, other, next, again } from "./data.nava"
      component App { state open = false view { p "{other}" button onclick={open = !open} "open" button onclick={next} "next" button onclick={again} "again"
        if {open} { b "{size}" when list { pending { i "wait" } failed e { i "no" } ready { i "{list[0]}" } } } } }`
  });
  await tick(); assert.deepEqual(CALLS, []); click('next'); await tick(); assert.deepEqual(CALLS, []);
  click('open'); await tick(); assert.deepEqual(CALLS, [2], 'once, with the newest value'); assert.equal(app.querySelector('b').textContent + app.querySelector('i').textContent, '22');
  click('open'); await tick(); click('open'); await tick(); assert.deepEqual(CALLS, [2], 'kept'); assert.equal(app.querySelector('i').textContent, '2');
  click('open'); await tick(); click('next'); await tick(); assert.deepEqual(CALLS, [2, 3], 'not stopped with the part that asked first');
  click('open'); await tick(); assert.equal(app.querySelector('i').textContent, '3'); click('again'); await tick(); assert.deepEqual(CALLS, [2, 3, 3]); stop();
});
