// Source maps: they tell the browser which line of a .nava file a piece of JavaScript came from.
// The compiler puts marks in the code it writes, each with a position in the source.
// takeMarks() removes them and turns them into a map.
const MARK = /\uE000(\d+)\uE001/g;
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export const mark = pos => `\uE000${pos}\uE001`;
export const unmark = code => code.replace(MARK, '');

export function takeMarks(code, source, file) {
  const starts = [0];
  for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  const place = pos => {
    let low = 0, high = starts.length - 1;
    while (low < high) { const mid = (low + high + 1) >> 1; if (starts[mid] <= pos) low = mid; else high = mid - 1; }
    return [low, pos - starts[low]];
  };
  let line = 0, column = 0;
  const lines = code.split('\n').map(text => {
    let shift = 0, before = 0, at = -1;
    const found = [];
    for (const m of text.matchAll(MARK)) {
      const col = m.index - shift; shift += m[0].length;
      if (col === at) found.pop(); // Two marks at one spot: the last one is the most exact.
      at = col; found.push([col, ...place(+m[1])]);
    }
    return found.map(([col, l, c]) => {
      const s = number(col - before) + 'A' + number(l - line) + number(c - column);
      before = col; line = l; column = c; return s;
    }).join(',');
  });
  return { code: unmark(code), map: { version: 3, sources: [file], sourcesContent: [source], names: [], mappings: lines.join(';') } };
}

// A number the way source maps write it (base 64, VLQ).
function number(n) {
  let v = n < 0 ? (-n << 1) | 1 : n << 1, out = '';
  do { const digit = v & 31; v >>>= 5; out += CHARS[v ? digit | 32 : digit]; } while (v);
  return out;
}
