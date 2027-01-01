import assert from 'node:assert';
import { SourceMap } from 'node:module';
import test from 'node:test';
import { compile } from 'navajs/compiler';
import { takeMarks } from '../packages/navajs/maps.js';

const flat = code => code.replace(/"(?:\\.|[^"\\])*"/g, t => t.replace(/\s+/g, ' ')).replace(/\s+/g, '').replace(/;+/g, ';');
// Left and right must compile to the same.
const same = (typed, plain, options) => assert.equal(flat(compile(typed, options).code), flat(compile(plain, options).code), typed);
const A = (members, view = 'p "x"') => `component A {\n  ${members}\n  view { ${view} }\n}`;

test('types on everything that has a name', () => {
  same('component Card(title: string, price?: number, size: "S" | "M", save: (a: { b: number }, c: string) => void) { view { p "{title} {price}" } }', 'component Card(title, price, size, save) { view { p "{title} {price}" } }');
  for (const [typed, plain] of [
    ['state n: number = 1', 'state n = 1'],
    ['state list: { id: number, tags?: string[] }[] = []', 'state list = []'],
    ['state f: () => void = () => {}', 'state f = () => {}'],
    ['state m: Map<string, Array<number>> = new Map<string, Array<number>>()', 'state m = new Map()'],
    ['state list = [] as string[]\n  state b = 2', 'state list = []\n  state b = 2'],
    ['state list = ([] as string[])', 'state list = ([])'],
    ['state x = { a: 1 } satisfies Thing', 'state x = { a: 1 }'],
    ['state x = <Thing>{ a: 1 }', 'state x = { a: 1 }'],
    ['state n = 1\n  derived t: number = n! * 2', 'state n = 1\n  derived t = n * 2'],
    ['state n = 1\n  derived f = (a: number): number => a + n', 'state n = 1\n  derived f = (a) => a + n'],
    ['fn add<T extends { id: number }>(a: T, b?: number, ...rest: T[]): Promise<{ ok: boolean }> { return a }', 'fn add(a, b, ...rest) { return a }'],
    ['fn f({ a, b }: { a: number, b: string } = {}, [c]: number[]) { return a }', 'fn f({ a, b } = {}, [c]) { return a }'],
    ['fn f(a = 1 as number) { return a }', 'fn f(a = 1) { return a }']
  ]) same(A(typed), A(plain));
});

test('types inside code', () => {
  const base = 'state n = 1\n  state list = []\n  state box = null\n  ';
  for (const [typed, plain] of [
    ['let a: number = n, b!: string; n = a', 'let a = n, b; n = a'],
    ['n = (list as number[]).length', 'n = (list).length'],
    ['(list as number[]).push(n as number)', '(list).push(n)'],
    ['box!.x!.y = n!', 'box.x.y = n'],
    ['n = Number(get<User>("x"))', 'n = Number(get("x"))'],
    ['n = get<Map<string, User[]>>("x")', 'n = get("x")'],
    ['const x = { n: n as number, list }', 'const x = { n: n, list }'],
    ['if ((n as number) === (box as number)) n = 2', 'if ((n) === (box)) n = 2'],
    ['if (list.includes(n as number)) n = 2', 'if (list.includes(n)) n = 2'],
    ['interface Q { a: number } type R = Q | null; n = 2', 'n = 2'],
    ['class C<T> extends D<T> implements E, F { private readonly x?: number = 1; y: string; go(a: T): void {} }', 'class C extends D { x = 1; y; go(a) {} }'],
    ['const f = async <T,>(a: T): Promise<T> => a', 'const f = async (a) => a'],
    ['const a = list as any\n    ;[1].map((x: number) => x)', 'const a = list\n    ;[1].map((x) => x)'],
    ['const a = list as any\n    [n].map(f)', 'const a = list;\n    [n].map(f)'],
    ['for (const x of list as number[]) n = x', 'for (const x of list) n = x'],
    ['try { } catch (e: unknown) { n = (e as Error).message }', 'try { } catch (e) { n = (e).message }'],
    ['function g(a: string): string\n    function g(a: any) { return a }', 'function g(a) { return a }']
  ]) { same(A(`${base}fn f() { ${typed} }`), A(`${base}fn f() { ${plain} }`)); }
  same(A(`${base}connect { const t: number = setInterval(() => n += 1, 9) as number\n cleanup { clearInterval(t as number) } }\n watch n { let a: number = n }`),
    A(`${base}connect { const t = setInterval(() => n += 1, 9)\n cleanup { clearInterval(t) } }\n watch n { let a = n }`));
  same(A(base, 'each {list as Item[]} as x, i { Card item={x as Item} done={(a: Item) => n = 1} b "{(x as Item).name!}" } input bind={n!} button onclick={(event.target as HTMLElement).focus()} "x" canvas ref={box} div class={n as any} "x"').replace(/$/, ' export component Card(item, done) { view { p "x" } }').replace('component A', 'export component A'),
    A(base, 'each {list} as x, i { Card item={x} done={(a) => n = 1} b "{(x).name}" } input bind={n} button onclick={(event.target).focus()} "x" canvas ref={box} div class={n} "x"').replace(/$/, ' export component Card(item, done) { view { p "x" } }').replace('component A', 'export component A'));
});

test('normal JavaScript stays as it was', () => {
  for (const code of ['n = a < b && c > (d)', 'n = a<b && c>(d)', 'n = a < b', 'n = a ? (b) : c', 'const as = 1, type = 2; n = as + type', 'n = a\n    !b', 'label: for (;;) break label', 'n = x<y>z', 'n = /<a>(b)/.test(q)', 'n = `a<b>(c)`'])
    assert.ok(flat(compile(A(`state n = 1\n  fn f() { ${code} }`)).code).includes(flat(code.replace(/\bn\b/g, 'n.value'))), code);
  compile(A('state type = 1\n  state as = 2\n  fn f(type) { as = type }', 'each {[1]} as as { p "{as}{type}" }'));
});

test('type and interface, import and export', () => {
  const src = `import type { User } from "./user.ts"
import type Thing from "./thing.ts"
import { type Product, kr, type Cart as C, add } from "./shop.js"
import { type Row, rows } from "./rows.nava"

export type Size = "S" | "M"
  | "L"
interface Box<T> { a: T, b(): { c: number } }

export state size: Size = "M"
export fn pick(s: Size): void { size = s }`;
  const r = compile(src, { modules: { './rows.nava': { Row: 'type', rows: 'state' } } });
  assert.equal(r.imports.length, 2); assert.equal(flat(r.imports[0]), 'import{kr,add}from"./shop.js";'); assert.deepEqual(r.kinds, { Size: 'type', size: 'state', pick: 'fn' });
  assert.ok(!/Box|interface|"L"/.test(r.code));
  assert.deepEqual(compile('export type A = number').kinds, { A: 'type' });
  assert.equal(compile('import type from "./type.js"\nexport fn f() { type() }').imports.length, 1);
  assert.throws(() => compile('import { Row } from "./rows.nava"\nexport state a = 1', { modules: { './rows.nava': { Row: 'type' } } }), /import \{ type Row \}/);
});

test('mistakes are shown where they are', () => {
  const where = (src, word, re) => assert.throws(() => compile(src), e => { assert.match(e.message, re); assert.equal(src.slice(e.pos, e.pos + word.length), word, `${e.message} at ${src.slice(e.pos, e.pos + 12)}`); return true; });
  where(A('state n: number = 1\n  derived d: number = (n as number)++'), 'n as', /only computes/);
  where(A('fn f(a: number) { let b: string = ; }'), '; }', /Unexpected/);
  where(A('fn f() { enum E { A } }'), 'enum', /no `enum`/); where('enum E { A }', 'enum', /no `enum`/);
  where(A('type X = 1'), 'type', /outside the component/);
  where('component A(a: string, b = 2) { view { p "x" } }', 'b = 2', /only a name/);
  where(A('state n: = 1'), '= 1', /Unexpected/);
  where(A('state n: number = 1\n  watch n { const x: number = 1; n = x }'), 'n = x', /watches/);
});

test('source maps with types', () => {
  const src = A('state user: User | null = null\n  fn greet<T>(a: T): void { const b: string = (a as string); boom(b!, user!.name) }', 'button onclick={greet<string>("x")} "x"');
  const { code, map } = takeMarks(compile(src, { marks: true }).code, src, 'A.nava');
  const line = code.split('\n').findIndex(l => l.includes('boom')), e = new SourceMap(map).findEntry(line, code.split('\n')[line].indexOf('name'));
  assert.ok(src.split('\n')[e.originalLine].slice(e.originalColumn).startsWith('name'));
});
