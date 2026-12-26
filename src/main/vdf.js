'use strict';
// Reader for Valve's KeyValues text format (.vdf / .acf). Keys are lower-cased
// because Steam is not consistent about their case between versions.
function parseVdf(text) {
  const re = /"((?:[^"\\]|\\.)*)"|([{}])|\/\/[^\n]*/g;
  const root = {};
  const stack = [root];
  let key = null;
  let m;
  while ((m = re.exec(text))) {
    if (m[2] === '{') {
      if (key === null) continue;
      const child = {};
      stack[stack.length - 1][key] = child;
      stack.push(child);
      key = null;
    } else if (m[2] === '}') {
      if (stack.length > 1) stack.pop();
      key = null;
    } else if (m[1] !== undefined) {
      const value = m[1].replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
      if (key === null) key = value.toLowerCase();
      else {
        stack[stack.length - 1][key] = value;
        key = null;
      }
    }
  }
  return root;
}

module.exports = { parseVdf };
