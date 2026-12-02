/**
 * FRX `<ScriptText>` boolean flags. DOM-free, ES5-safe.
 *
 * A report script may declare `public bool IsAvg;` and set it in an event handler
 * (`IsAvg = <C# expr>;`). The designer has no script state, so when the flag is assigned
 * exactly once with a non-literal right-hand side (any number of `= true/false`
 * initialisers aside), that right-hand side stands in for the flag wherever a C# expression
 * of the report names it. Any other shape is left alone (the flag stays unconvertible).
 */

const OPEN = "\u0001";
const CLOSE = "\u0002";

/** Drop comments and swap string/char literals for `\u0001N\u0002` placeholders (restored with `restore`). */
function sanitize(src: string): { text: string; strings: string[] } {
  const strings: string[] = [];
  let out = "";
  let i = 0;
  const keep = (lit: string): void => {
    out += OPEN + strings.length + CLOSE;
    strings.push(lit);
  };
  while (i < src.length) {
    const ch = src.charAt(i);
    const two = src.substring(i, i + 2);
    if (two === "@\"") {
      let j = i + 2;
      while (j < src.length && (src.charAt(j) !== '"' || src.charAt(j + 1) === '"')) j += src.charAt(j) === '"' ? 2 : 1;
      keep(src.substring(i, j + 1));
      i = j + 1;
    } else if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < src.length && src.charAt(j) !== ch) j += src.charAt(j) === "\\" ? 2 : 1;
      keep(src.substring(i, j + 1));
      i = j + 1;
    } else if (two === "//") {
      while (i < src.length && src.charAt(i) !== "\n") i++;
    } else if (two === "/*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
    } else {
      out += ch;
      i++;
    }
  }
  return { text: out, strings };
}

function restore(text: string, strings: string[]): string {
  return text.replace(new RegExp(OPEN + "(\\d+)" + CLOSE, "g"), (_m, n) => strings[Number(n)]);
}

type Block = "method" | "other" | "type";

const CONTROL = /^\s*(?:if|else|for|foreach|while|do|switch|try|catch|finally|lock|using|checked|unchecked|get|set)\b|=>\s*$|\belse\s*$/;

/** For every index: kind of the innermost block, and where the current statement starts. */
function scopeMap(text: string): { kind: Block[]; start: number[] } {
  const kind: Block[] = [];
  const start: number[] = [];
  const stack: Block[] = [];
  let stmt = 0;
  let paren = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    kind.push(stack.length ? stack[stack.length - 1] : "other");
    start.push(stmt);
    if (ch === "(") paren++;
    else if (ch === ")") paren = Math.max(0, paren - 1);
    else if (ch === ";" && paren === 0) stmt = i + 1;
    else if (ch === "{") {
      const header = text.substring(stmt, i);
      stack.push(/\b(?:class|struct|interface|namespace)\b/.test(header) ? "type" : CONTROL.test(header) || !/\)\s*$/.test(header) ? "other" : "method");
      stmt = i + 1;
    } else if (ch === "}") {
      stack.pop();
      stmt = i + 1;
    }
  }
  return { kind, start };
}

/** `Convert.ToString(Report.GetColumnValue("A.B"))` and `Report.GetColumnValue("A.B")` -> `[A.B]`. Only this call form. */
function columnRefs(expr: string): string {
  return expr
    .replace(/Convert\s*\.\s*ToString\s*\(\s*Report\s*\.\s*GetColumnValue\s*\(\s*"([A-Za-z_]\w*\.\w+)"\s*\)\s*\)/g, "[$1]")
    .replace(/Report\s*\.\s*GetColumnValue\s*\(\s*"([A-Za-z_]\w*\.\w+)"\s*\)/g, "[$1]");
}

/**
 * name -> C# right-hand side, for the flags that qualify: declared `public bool`, and exactly one
 * non-literal assignment that is a plain statement of a method body (not under if/else/for/while/
 * switch/?: and not in an accessor or lambda), so it is not conditional.
 */
export function parseScriptFlags(script: string): Record<string, string> {
  const { text: src, strings } = sanitize(script);
  const scope = scopeMap(src);
  const out: Record<string, string> = Object.create(null);
  const decl = /\bpublic\s+bool\s+([A-Za-z_]\w*)\s*[;=]/g;
  let m: RegExpExecArray | null;
  while ((m = decl.exec(src)) !== null) {
    const name = m[1];
    if (name in out) continue;
    if (new RegExp("(?:^|[^\\w.])" + name + "\\s*(?:[|&^]=|\\+\\+|--)").test(src)) continue;
    const re = new RegExp("(^|[^\\w.])" + name + "\\s*=(?!=)\\s*([^;]+);", "g");
    const rhs: string[] = [];
    let plain = true;
    let a: RegExpExecArray | null;
    while ((a = re.exec(src)) !== null) {
      const v = a[2].trim();
      if (v === "true" || v === "false") continue;
      const pos = a.index + a[1].length;
      if (scope.kind[pos] !== "method" || src.substring(scope.start[pos], pos).trim() !== "") plain = false;
      rhs.push(v);
    }
    if (rhs.length === 1 && plain) out[name] = columnRefs(restore(rhs[0], strings));
  }
  return out;
}

/** Replace each flag identifier in a C# expression with its parenthesised right-hand side. */
export function substituteFlags(expr: string, flags: Record<string, string>): string {
  let out = "";
  let i = 0;
  while (i < expr.length) {
    const ch = expr.charAt(i);
    if (ch === '"') {
      let j = i + 1;
      while (j < expr.length && expr.charAt(j) !== '"') j += expr.charAt(j) === "\\" ? 2 : 1;
      out += expr.substring(i, j + 1);
      i = j + 1;
    } else if (ch === "[") {
      const close = expr.indexOf("]", i + 1);
      const end = close < 0 ? expr.length : close + 1;
      out += expr.substring(i, end);
      i = end;
    } else if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < expr.length && /\w/.test(expr.charAt(j))) j++;
      const id = expr.substring(i, j);
      const prev = out.replace(/\s+$/, "").slice(-1);
      out += id in flags && prev !== "." ? "(" + flags[id] + ")" : id;
      i = j;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}
