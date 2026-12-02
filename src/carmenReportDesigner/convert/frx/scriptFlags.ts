/**
 * FRX `<ScriptText>` boolean flags. DOM-free, ES5-safe.
 *
 * A report script may declare `public bool IsAvg;` and set it in an event handler
 * (`IsAvg = <C# expr>;`). The designer has no script state, so when the flag is assigned
 * exactly once with a non-literal right-hand side (any number of `= true/false`
 * initialisers aside), that right-hand side stands in for the flag wherever a C# expression
 * of the report names it. Any other shape is left alone (the flag stays unconvertible).
 */

/** Strip `//` and block comments, leaving string literals alone. */
function stripComments(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    const two = src.substring(i, i + 2);
    if (ch === '"') {
      let j = i + 1;
      while (j < src.length && src.charAt(j) !== '"') j += src.charAt(j) === "\\" ? 2 : 1;
      out += src.substring(i, j + 1);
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
  return out;
}

/** `Convert.ToString(Report.GetColumnValue("A.B"))` and `Report.GetColumnValue("A.B")` -> `[A.B]`. Only this call form. */
function columnRefs(expr: string): string {
  return expr
    .replace(/Convert\s*\.\s*ToString\s*\(\s*Report\s*\.\s*GetColumnValue\s*\(\s*"([A-Za-z_]\w*\.\w+)"\s*\)\s*\)/g, "[$1]")
    .replace(/Report\s*\.\s*GetColumnValue\s*\(\s*"([A-Za-z_]\w*\.\w+)"\s*\)/g, "[$1]");
}

/** name -> C# right-hand side, for the flags that qualify (declared `public bool`, one non-literal assignment). */
export function parseScriptFlags(script: string): Record<string, string> {
  const src = stripComments(script);
  const out: Record<string, string> = Object.create(null);
  const decl = /\bpublic\s+bool\s+([A-Za-z_]\w*)\s*[;=]/g;
  let m: RegExpExecArray | null;
  while ((m = decl.exec(src)) !== null) {
    const name = m[1];
    if (name in out) continue;
    if (new RegExp("(?:^|[^\\w.])" + name + "\\s*(?:[|&^]=|\\+\\+|--)").test(src)) continue;
    const re = new RegExp("(^|[^\\w.])" + name + "\\s*=(?!=)\\s*([^;]+);", "g");
    const rhs: string[] = [];
    let a: RegExpExecArray | null;
    while ((a = re.exec(src)) !== null) {
      const v = a[2].trim();
      if (v !== "true" && v !== "false") rhs.push(v);
    }
    if (rhs.length === 1) out[name] = columnRefs(rhs[0]);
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
