import { readFile } from 'node:fs/promises';
import { compile, readModules } from './compiler.js';

// Turns each .nava file into a JavaScript module.
// `export component` makes a named export; a file's only export is also its default.
export default function nava() {
  let dev = false;
  return {
    name: 'nava',
    // One shared runtime, also when a dependency brings its own copy.
    config: () => ({ optimizeDeps: { exclude: ['navajs'] }, resolve: { dedupe: ['navajs'] } }),
    configResolved(config) { dev = config.command === 'serve' && !config.isProduction; },
    async transform(src, id) {
      if (!id.split('?')[0].endsWith('.nava')) return;
      const modules = await readModules(src, async path => {
        const file = (await this.resolve(path, id))?.id.split('?')[0];
        if (!file) return null;
        this.addWatchFile(file); // Compile again when an export changes from state to fn, say.
        return readFile(file, 'utf8');
      });
      let r;
      try {
        r = compile(src, { dev, id, modules });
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
        `export { ${[...r.exported, ...r.shared].join(', ')} };`,
        ...(r.main ? [`export default ${r.main};`] : []),
        // Keep state on save; reload only if exports were added, removed or renamed.
        // A file that shares state is not swapped alone: the files that use it are updated with it.
        ...(dev && !r.shared.length ? [`import.meta.hot?.accept(m => { if (m && Object.keys(m).sort().join() !== ${JSON.stringify(exports)}) import.meta.hot.invalidate(); });`] : [])
      ].join('\n');
      return { code, map: { mappings: '' } };
    }
  };
}
