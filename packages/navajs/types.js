// Types in .nava files. They are read and then replaced by spaces, so the rest of the compiler
// sees normal JavaScript and every position stays where it was. Nothing checks them yet.
import * as acorn from 'acorn';
import { tsPlugin } from '@sveltejs/acorn-typescript';

const Typed = acorn.Parser.extend(tsPlugin());
const settings = { ecmaVersion: 2022, allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true, locations: true };
const MODIFIERS = /\b(?:private|public|protected|readonly|override|abstract|declare)\b/g;

// Normal JavaScript can read get<User>(id) as two comparisons, so this needs a closer look.
const maybeGeneric = code => /[\w$]<[^<>=]*(?:<[^<>]*>[^<>]*)*>\s*[(`]/.test(code);

const at = (src, pos) => { const p = new Typed(settings, src, pos); p.nextToken(); return p; };
/** Where the type that starts with ":" at pos ends. */
export const typeEnd = (src, pos) => at(src, pos).tsParseTypeAnnotation().end;
/** Where <T, U> ends. */
export const parametersEnd = (src, pos) => at(src, pos).tsParseTypeParameters().end;
/** Where `type A = ...` or `interface A { ... }` ends, and its name. */
export function declaration(src, pos) { const n = at(src, pos).parseStatement(null, true); return { type: n.type, name: n.id?.name, end: n.end }; }

/** The end of the expression at pos, with or without types. */
export function expressionEnd(src, pos, options) {
  return either(() => {
    const end = acorn.parseExpressionAt(src, pos, options).end, rest = src.slice(end);
    return maybeGeneric(src.slice(pos, end)) || /^[\s)]*(?:(?:as|satisfies)\s|:|!(?!=))/.test(rest) ? null : end;
  }, () => Typed.parseExpressionAt(src, pos, settings).end);
}

/** The code with spaces where its types were. */
export function withoutTypes(code, expression, options, fail) {
  return either(() => {
    if (!expression) acorn.parse(code, options);
    else if (/[^\s)]/.test(code.slice(acorn.parseExpressionAt(code, 0, options).end).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''))) return null;
    return maybeGeneric(code) ? null : code;
  }, () => blank(code, expression ? Typed.parseExpressionAt(code, 0, settings) : Typed.parse(code, settings), fail));
}

// Plain JavaScript first. When that fails or is unsure, with types. Of two errors, the one further on helps most.
function either(plain, typed) {
  let first;
  try { const r = plain(); if (r != null) return r; } catch (e) { first = e; }
  try { return typed(); } catch (e) { throw !first || e.name === 'NavaError' || (e.pos ?? -1) > (first.pos ?? 0) ? e : first; }
}

function blank(code, tree, fail) {
  const out = [...Array(code.length)].map((_, i) => code[i]);
  const hide = (from, to) => { for (let i = from; i < to; i++) out[i] = ' '; };
  const after = (pos, re) => { const m = re.exec(code.slice(pos)); return m ? pos + m.index : pos; };
  (function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const T = n.type;
    if (typeof T !== 'string') return;
    if (/^TS(Enum|Module|ImportEquals|ExportAssignment|ParameterProperty)/.test(T)) fail(T === 'TSEnumDeclaration' ? 'Nava has no `enum`. Use a type such as `type Size = "S" | "M"`, or an object.' : 'This part of TypeScript makes code when it runs. In Nava, types only describe.', n.start);
    if (T === 'TSAsExpression' || T === 'TSSatisfiesExpression') {
      walk(n.expression);
      const from = after(n.expression.end, /\b(?:as|satisfies)\b/); hide(from, n.end);
      if (/^[ \t]*\r?\n\s*[([`]/.test(code.slice(n.end))) out[from] = ';'; // or the next line would join this one
      return;
    }
    if (T === 'TSNonNullExpression') { walk(n.expression); hide(n.end - 1, n.end); return; }
    if (T === 'TSTypeAssertion') { hide(n.start, after(n.typeAnnotation.end, />/) + 1); walk(n.expression); return; }
    if (T.startsWith('TS')) { hide(n.start, n.end); return; }
    if (T === 'Identifier') {
      if (n.name === 'this') fail('A `this` parameter does nothing in Nava. Remove it.', n.start);
      if (n.typeAnnotation || n.optional) hide(n.start + n.name.length, n.end); return;
    }
    if (T === 'PropertyDefinition' || T === 'MethodDefinition') {
      for (const m of code.slice(n.start, n.key.start).matchAll(MODIFIERS)) hide(n.start + m.index, n.start + m.index + m[0].length);
      if (T === 'PropertyDefinition' && (n.typeAnnotation || n.optional || n.definite)) { const from = after(n.key.end, /[?!:]/); hide(from, n.typeAnnotation ? n.typeAnnotation.end : from + 1); }
    }
    if (/^Class/.test(T)) { hide(after((n.superClass || n.id || n).end === n.end ? n.start : (n.superClass || n.id).end, /\bimplements\b|\{/), n.body.start); }
    for (const k in n) {
      const x = n[k];
      if (k === 'loc' || k === 'type' || !x || typeof x !== 'object') continue;
      if (/^(typeAnnotation|returnType|typeParameters|typeArguments|superTypeParameters|superTypeArguments)$/.test(k)) hide(x.start, x.end);
      else if (k !== 'implements') walk(x);
    }
  })(tree);
  return out.join('');
}
