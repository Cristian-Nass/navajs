import assert from 'node:assert';
import { SourceMap } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { compile, NavaError } from 'navajs/compiler';
import { takeMarks } from '../packages/navajs/maps.js';

const src = `import { api } from "./api.js"

export state items = []

export component A(title) {
  state box = null
  state n = 1
  derived twice = [n, 2].includes(n) ? n * 2 : title
  load user = getUser(n)

  fn getUser(id) {
    const r = await api(id, { n })
    if (r.n === n) boom(r)
    return r
  }

  watch n {
    later(n)
  }

  connect {
    const t = setInterval(() => n += 1, 9)
    cleanup {
      stopIt(t)
      clearInterval(t)
    }
  }

  view {
    h1 class={twice > 2 ? "big" : ""} "Hi {title} and {crash.now}"
    each {items} as item, i {
      li onclick={items.splice(i, 1)} "{i}: {item.name}"
    } else { p "None" }
    if {n > 3} { Card item={items[0]} { b "x{missing.y}" } }
    when user { pending { p "..." } failed e { p "{e.message}" } ready { p "{user.name}" } }
    input bind={n}
    canvas ref={box}
  }
}

component Card(item) {
  view { p "{item.price}" children }
}
`;
const find = (text, word, from = 0) => { const at = text.indexOf(word, from), before = text.slice(0, at).split('\n'); return [before.length - 1, before.at(-1).length]; };
const build = (s, o) => takeMarks(compile(s, { marks: true, ...o }).code, s, 'A.nava');

test('a mapped name is the same name in the source', () => {
  for (const dev of [false, true]) {
    const { code, map } = build(src, { dev });
    assert.equal(code, compile(src, { dev }).code, 'marks change nothing else');
    const lines = src.split('\n'), m = new SourceMap(map); let names = 0;
    code.split('\n').forEach((text, l) => { for (const w of text.matchAll(/[A-Za-z_]\w+/g)) {
      const e = m.findEntry(l, w.index); if (e.generatedLine !== l || e.generatedColumn !== w.index) continue;
      const there = lines[e.originalLine].slice(e.originalColumn);
      if (/^(const|function|async|return)$/.test(w[0]) && !there.startsWith(w[0])) continue; // added by the compiler
      assert.ok(there.startsWith(w[0]), `${w[0]} -> ${there.slice(0, 20)}`); names++; } });
    assert.ok(names >= 30, String(names));
    for (const word of ['boom(', 'later(', 'stopIt(', 'crash', 'missing', 'setInterval(', 'splice(']) {
      const e = m.findEntry(...find(code, word)); assert.deepEqual([e.originalLine, e.originalColumn], find(src, word), word);
    }
    const use = m.findEntry(...find(code, '$.use(Card')); assert.equal(use.originalLine, find(src, 'Card item')[0]);
  }
});

test('marks leave every example as it was', async () => {
  const { default: examples } = await import('./examples.js');
  const dir = new URL('../packages/create-navajs/', import.meta.url);
  const files = ['template/src/App.nava', 'template/src/Counter.nava', ...readdirSync(new URL('template-router/src/pages/', dir)).filter(f => f.endsWith('.nava')).map(f => 'template-router/src/pages/' + f)].map(f => readFileSync(new URL(f, dir), 'utf8'));
  const works = s => { try { compile(s, { loose: true }); return true; } catch { return false; } }; // Some are mistakes on purpose.
  for (const s of [...files, ...Object.values(examples).filter(x => typeof x === 'string')].filter(works)) assert.equal(build(s, { loose: true }).code, compile(s, { loose: true }).code);
});

test('a mistake inside cleanup is shown where it is', () => {
  const s = 'component A {\n  connect {\n    const a = 1\n    cleanup    {\n      n = 2\n    }\n  }\n  derived n = 1\n  view { p "{n}" }\n}';
  assert.throws(() => compile(s), e => e instanceof NavaError && e.pos === s.indexOf('n = 2'));
});

test('changing an element is not changing the state that holds it', () => {
  const c = (body, ref = 'box') => compile(`component A { state box = null state els = { a: null } state n = 0 ${body} view { div ref={${ref}} "x{n}" } }`);
  c('connect { if (box) box.scrollTop = 100 }'); c('watch box { if (box) box.style.width = n + "px" }');
  c('connect { if (els.a) els.a.scrollTop = 1 }', 'els.a');
  assert.throws(() => c('connect { if (els.a) els.b = 1 }', 'els.a'), /Infinite loop/);
  assert.throws(() => c('connect { if (box) box = null }'), /Infinite loop/);
  assert.throws(() => c('connect { if (els.a) els.a.scrollTop = 1 }'), /Infinite loop/, 'not a ref');
  assert.throws(() => c('derived h = box.scrollTop = 1'), /only computes/);
});
