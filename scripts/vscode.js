// Builds the VS Code extension and puts the .vsix in the template of create-navajs.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
await build({
  entryPoints: [`${root}/packages/vscode/extension.js`], outfile: `${root}/packages/vscode/dist/extension.js`,
  bundle: true, minify: true, platform: 'node', format: 'cjs', external: ['vscode'], supported: { 'dynamic-import': true }
});
execFileSync(process.execPath, [`${root}/node_modules/@vscode/vsce/vsce`, 'package', '--allow-missing-repository', '--no-dependencies',
  '-o', `${root}/packages/create-navajs/template/nava-language.vsix`], { cwd: `${root}/packages/vscode`, stdio: 'inherit' });
