import { compile } from './compiler.js';

// Turns each .nava file into a JavaScript module.
// `export component` makes a named export; a file's only export is also its default.
export default function nava() {
  let dev = false;
  return {
    name: 'nava',
    // One shared runtime, also when a dependency brings its own copy.
    config: () => ({ optimizeDeps: { exclude: ['navajs'] }, resolve: { dedupe: ['navajs'] } }),
    configResolved(config) { dev = config.command === 'serve' && !config.isProduction; },
    transform(src, id) {
      if (!id.split('?')[0].endsWith('.nava')) return;
      let r;
      try {
        r = compile(src, { dev });
      } catch (e) {
        if (e.pos == null) throw e;
        const before = src.slice(0, e.pos).split('\n');
        const line = before.length, column = before.at(-1).length;
        const frame = src.split('\n').map((t, i) => `${String(i + 1).padStart(4)} | ${t}`)
          .flatMap((t, i) => (i + 1 === line ? [t, ' '.repeat(7 + column) + '^'] : [t]))
          .slice(Math.max(0, line - 3), line + 3).join('\n');
        this.error({ message: e.message, id, frame, loc: { file: id, line, column } });
      }
      const exports = [...r.exported, ...(r.main ? ['default'] : [])].sort().join();
      const code = [
        `import * as $ from 'navajs';`, ...r.imports, '', r.code, '',
        ...(dev ? r.names.map(n => `${n} = $.hot(${JSON.stringify(id + ':' + n)}, ${n});`) : []),
        `export { ${r.exported.join(', ')} };`,
        ...(r.main ? [`export default ${r.main};`] : []),
        // Keep state on save; reload only if exports were added, removed or renamed.
        ...(dev ? [`import.meta.hot?.accept(m => { if (m && Object.keys(m).sort().join() !== ${JSON.stringify(exports)}) import.meta.hot.invalidate(); });`] : [])
      ].join('\n');
      return { code, map: { mappings: '' } };
    }
  };
}
