// Shows compiler errors in the editor while you type.
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const bundled = require('../navajs/compiler.js');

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

exports.activate = context => {
  const problems = vscode.languages.createDiagnosticCollection('nava');
  const timers = new Map();

  async function check(doc) {
    if (doc.languageId !== 'nava') return;
    const { compile } = doc.uri.scheme === 'file' ? await compilerFor(doc.uri.fsPath) : bundled;
    try { compile(doc.getText()); problems.delete(doc.uri); }
    catch (e) {
      const at = doc.positionAt(e.pos || 0);
      const range = doc.getWordRangeAtPosition(at) || new vscode.Range(at, at.translate(0, 1));
      const d = new vscode.Diagnostic(range, e.message, vscode.DiagnosticSeverity.Error);
      d.source = 'Nava'; problems.set(doc.uri, [d]);
    }
  }
  const soon = doc => { const k = doc.uri.toString(); clearTimeout(timers.get(k)); timers.set(k, setTimeout(() => check(doc), 250)); };
  context.subscriptions.push(problems,
    vscode.workspace.onDidOpenTextDocument(check),
    vscode.workspace.onDidChangeTextDocument(e => soon(e.document)),
    vscode.workspace.onDidCloseTextDocument(d => { clearTimeout(timers.get(d.uri.toString())); problems.delete(d.uri); }));
  vscode.workspace.textDocuments.forEach(check);
};
