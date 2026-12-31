// Shows compiler errors in the editor while you type.
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const bundled = require('../navajs/compiler.js');
const { findPages } = require('../navajs/pages.js');

const loaded = new Map();

// The project's own version of Nava if it has one, otherwise the one packed in this extension.
async function compilerFor(file) {
  for (let dir = path.dirname(file); ; dir = path.dirname(dir)) {
    for (const place of ['node_modules/navajs/compiler.js', 'nava/compiler.js']) {
      const found = path.join(dir, place);
      if (!fs.existsSync(found)) continue;
      try {
        if (!loaded.has(found)) loaded.set(found, await import(pathToFileURL(found).href));
        return loaded.get(found);
      } catch { /* Not installed completely; use the packed one. */ }
    }
    if (dir === path.dirname(dir)) return bundled;
  }
}

// The addresses of the app that a file belongs to, so that links can be checked.
function routesFor(file) {
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (!fs.existsSync(path.join(dir, 'src/pages'))) continue;
    try { return findPages(dir).pages.map(p => p.route); } catch { return null; }
  }
  return null;
}

exports.activate = context => {
  const problems = vscode.languages.createDiagnosticCollection('nava');
  const timers = new Map();

  async function check(doc) {
    if (doc.languageId !== 'nava') return;
    const isFile = doc.uri.scheme === 'file', text = doc.getText();
    const { compile, readModules } = isFile ? await compilerFor(doc.uri.fsPath) : bundled;
    // Look at the imported .nava files too, unsaved changes included.
    const modules = isFile && readModules ? await readModules(text, async p => {
      const file = path.resolve(path.dirname(doc.uri.fsPath), p);
      const open = vscode.workspace.textDocuments.find(d => d.uri.scheme === 'file' && path.relative(d.uri.fsPath, file) === '');
      return open ? open.getText() : fs.existsSync(file) ? fs.promises.readFile(file, 'utf8') : null;
    }) : {};
    if (text !== doc.getText()) return; // Changed meanwhile; a newer check is on its way.
    try { compile(text, { modules, routes: isFile ? routesFor(doc.uri.fsPath) : null }); problems.delete(doc.uri); }
    catch (e) {
      const at = doc.positionAt(e.pos || 0);
      const range = doc.getWordRangeAtPosition(at) || new vscode.Range(at, at.translate(0, 1));
      const d = new vscode.Diagnostic(range, e.message, vscode.DiagnosticSeverity.Error);
      d.source = 'Nava'; problems.set(doc.uri, [d]);
    }
  }
  // A change in one file can cause or fix errors in the files that import it.
  const all = () => vscode.workspace.textDocuments.forEach(check);
  const soon = doc => { const k = doc.uri.toString(); clearTimeout(timers.get(k)); timers.set(k, setTimeout(all, 250)); };
  context.subscriptions.push(problems,
    vscode.workspace.onDidOpenTextDocument(check),
    vscode.workspace.onDidChangeTextDocument(e => e.document.languageId === 'nava' && soon(e.document)),
    vscode.workspace.onDidCloseTextDocument(d => { clearTimeout(timers.get(d.uri.toString())); problems.delete(d.uri); }));
  all();
};
