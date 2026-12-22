// Reads the rules and question files (YAML).
// It supports only the simple style those files use, and names the line when something is wrong.

export function parseYaml(text, fileName = "file") {
  const lines = [];
  text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw, i) => {
    const n = i + 1;
    if (/^\s*(#|$)/.test(raw)) return;
    if (/^\s*\t/.test(raw)) fail(n, "this line is indented with the Tab key. Use spaces instead");
    lines.push({ n, indent: raw.match(/^ */)[0].length, text: raw.trim() });
  });

  function fail(n, why) {
    throw new Error(`${fileName}, line ${n}: ${why}.`);
  }

  let pos = 0;
  if (!lines.length) return null;
  const result = block(lines[0].indent);
  if (pos < lines.length) fail(lines[pos].n, "the indentation doesn't line up with the lines above");
  return result;

  function block(indent) {
    return isItem(lines[pos].text) ? list(indent) : map(indent);
  }

  function isItem(t) {
    return t === "-" || t.startsWith("- ");
  }

  function list(indent) {
    const out = [];
    while (pos < lines.length && lines[pos].indent === indent && isItem(lines[pos].text)) {
      const line = lines[pos];
      const rest = line.text.slice(1).trimStart();
      if (!rest) fail(line.n, "there is nothing after the dash");
      if (keyOf(rest)) {
        // "- id: ..." starts a group of lines. Treat the dash as extra indentation.
        const inner = indent + (line.text.length - rest.length);
        lines[pos] = { n: line.n, indent: inner, text: rest };
        out.push(map(inner));
      } else {
        out.push(value(rest, line.n));
        pos++;
      }
    }
    return out;
  }

  function map(indent) {
    const out = {};
    while (pos < lines.length && lines[pos].indent === indent && !isItem(lines[pos].text)) {
      const line = lines[pos];
      const found = keyOf(line.text);
      if (!found) fail(line.n, "expected a name, a colon and a space, such as limit: 20");
      const [key, rest] = found;
      if (Object.hasOwn(out, key)) fail(line.n, `"${key}" appears twice in the same entry`);
      pos++;
      if (rest && !rest.startsWith("#")) {
        out[key] = value(rest, line.n);
      } else if (pos < lines.length && (lines[pos].indent > indent || (lines[pos].indent === indent && isItem(lines[pos].text)))) {
        out[key] = block(lines[pos].indent);
      } else {
        out[key] = null;
      }
    }
    return out;
  }

  function keyOf(t) {
    const m = t.match(/^([A-Za-z_][A-Za-z0-9_]*):(?:\s+(.*))?$/);
    return m && [m[1], m[2] || ""];
  }

  // One value on a line: "text", 20, [a, b] or {a: 1}.
  function value(src, n) {
    let i = 0;
    const skip = () => { while (src[i] === " ") i++; };
    const v = read(false);
    skip();
    if (i < src.length && !(src[i] === "#" && src[i - 1] === " ")) {
      fail(n, "there is extra text after the value. Check the quotes");
    }
    return v;

    function read(inside) {
      skip();
      const c = src[i];
      if (c === '"' || c === "'") return quoted(c);
      if (c === "[") {
        const out = [];
        i++;
        for (;;) {
          skip();
          if (src[i] === "]") { i++; return out; }
          out.push(read(true));
          comma("]");
        }
      }
      if (c === "{") {
        const out = {};
        i++;
        for (;;) {
          skip();
          if (src[i] === "}") { i++; return out; }
          const m = src.slice(i).match(/^([A-Za-z_][A-Za-z0-9_]*):\s+/);
          if (!m) fail(n, "expected a name, a colon and a space inside the curly brackets");
          if (Object.hasOwn(out, m[1])) fail(n, `"${m[1]}" appears twice`);
          i += m[0].length;
          out[m[1]] = read(true);
          comma("}");
        }
      }
      const m = src.slice(i).match(inside ? /^[^,\]}]*/ : /^.*?(?=\s+#|$)/);
      i += m[0].length;
      const word = m[0].trim();
      if (word === "null" || word === "~") return null;
      if (/^-?\d+(\.\d+)?$/.test(word)) return Number(word);
      fail(n, `put this wording inside "double quotes": ${word || "(blank)"}`);
    }

    function comma(end) {
      skip();
      if (src[i] === ",") i++;
      else if (src[i] !== end) fail(n, `a comma or ${end} is missing`);
    }

    function quoted(q) {
      let out = "";
      for (i++; i < src.length; i++) {
        if (q === '"' && src[i] === "\\") {
          const next = src[++i];
          if (next !== '"' && next !== "\\") fail(n, "a backslash can only come before a quote mark");
          out += next;
        } else if (src[i] === q) {
          i++;
          return out;
        } else out += src[i];
      }
      fail(n, "a closing quote mark is missing");
    }
  }
}
