/**
 * DOM-free, ES5-safe XML reader for FastReport (.frx) files.
 * Produces a plain element tree; text content is ignored except `<ScriptText>`'s (`text`).
 */

export interface XNode {
  tag: string;
  attrs: Record<string, string>;
  children: XNode[];
  /** Decoded text of a `<ScriptText>` element (the report script); absent elsewhere. */
  text?: string;
}

export class FrxConvertError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FrxConvertError';
    Object.setPrototypeOf(this, FrxConvertError.prototype);
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  quot: '"',
  amp: '&',
  lt: '<',
  gt: '>',
  apos: "'",
};

function fromCodePoint(cp: number): string {
  if (cp > 0xffff) {
    const c = cp - 0x10000;
    return String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 0x3ff));
  }
  return String.fromCharCode(cp);
}

function decodeEntities(s: string): string {
  if (s.indexOf('&') < 0) return s;
  let out = '';
  let i = 0;
  const n = s.length;
  while (i < n) {
    const amp = s.indexOf('&', i);
    if (amp < 0) {
      out += s.substring(i);
      break;
    }
    out += s.substring(i, amp);
    const semi = s.indexOf(';', amp + 1);
    if (semi < 0 || semi - amp > 12) {
      out += '&';
      i = amp + 1;
      continue;
    }
    const name = s.substring(amp + 1, semi);
    let rep: string | undefined;
    if (name.charAt(0) === '#') {
      const isHex = name.charAt(1) === 'x' || name.charAt(1) === 'X';
      const cp = isHex ? parseInt(name.substring(2), 16) : parseInt(name.substring(1), 10);
      if (!isNaN(cp) && cp >= 0 && cp <= 0x10ffff) rep = fromCodePoint(cp);
    } else if (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)) {
      rep = NAMED_ENTITIES[name];
    }
    if (rep === undefined) {
      out += '&';
      i = amp + 1;
    } else {
      out += rep;
      i = semi + 1;
    }
  }
  return out;
}

function isSpace(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function isNameEnd(c: number): boolean {
  return isSpace(c) || c === 47 /* / */ || c === 62 /* > */ || c === 61 /* = */;
}

export function readXml(xml: string): XNode {
  const n = xml.length;
  let i = xml.charCodeAt(0) === 0xfeff ? 1 : 0;
  const stack: XNode[] = [];
  let root: XNode | null = null;

  const fail = (msg: string): never => {
    throw new FrxConvertError(msg + ' (at offset ' + i + ')');
  };

  const skipPast = (marker: string, what: string): void => {
    const end = xml.indexOf(marker, i);
    if (end < 0) fail('Unterminated ' + what);
    i = end + marker.length;
  };

  while (i < n) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) break;
    i = lt;
    if (xml.startsWith('<!--', i)) {
      skipPast('-->', 'comment');
    } else if (xml.startsWith('<![CDATA[', i)) {
      skipPast(']]>', 'CDATA section');
    } else if (xml.startsWith('<?', i)) {
      skipPast('?>', 'processing instruction');
    } else if (xml.startsWith('<!', i)) {
      skipPast('>', 'declaration');
    } else if (xml.charAt(i + 1) === '/') {
      const gt = xml.indexOf('>', i);
      if (gt < 0) fail('Unterminated closing tag');
      const name = xml.substring(i + 2, gt).replace(/\s+$/, '');
      const top = stack.pop();
      if (!top) fail('Unexpected closing tag </' + name + '>');
      else if (top.tag !== name) {
        fail('Mismatched closing tag </' + name + '>, expected </' + top.tag + '>');
      }
      i = gt + 1;
    } else {
      i++;
      const nameStart = i;
      while (i < n && !isNameEnd(xml.charCodeAt(i))) i++;
      const node: XNode = { tag: xml.substring(nameStart, i), attrs: {}, children: [] };
      if (!node.tag) fail('Empty tag name');
      let selfClose = false;
      for (;;) {
        while (i < n && isSpace(xml.charCodeAt(i))) i++;
        if (i >= n) fail('Unterminated tag <' + node.tag + '>');
        const c = xml.charCodeAt(i);
        if (c === 62) {
          i++;
          break;
        }
        if (c === 47) {
          if (xml.charAt(i + 1) !== '>') fail('Malformed tag <' + node.tag + '>');
          i += 2;
          selfClose = true;
          break;
        }
        const aStart = i;
        while (i < n && !isNameEnd(xml.charCodeAt(i))) i++;
        const aName = xml.substring(aStart, i);
        if (!aName) fail('Malformed attribute in <' + node.tag + '>');
        while (i < n && isSpace(xml.charCodeAt(i))) i++;
        if (xml.charAt(i) !== '=') fail('Attribute "' + aName + '" has no value');
        i++;
        while (i < n && isSpace(xml.charCodeAt(i))) i++;
        const q = xml.charAt(i);
        if (q !== '"' && q !== "'") fail('Attribute "' + aName + '" value is not quoted');
        const vEnd = xml.indexOf(q, i + 1);
        if (vEnd < 0) fail('Unterminated attribute "' + aName + '"');
        node.attrs[aName] = decodeEntities(xml.substring(i + 1, vEnd));
        i = vEnd + 1;
      }
      if (stack.length > 0) stack[stack.length - 1].children.push(node);
      else if (root) fail('Multiple root elements');
      else root = node;
      if (!selfClose) {
        stack.push(node);
        if (node.tag === 'ScriptText') {
          const end = xml.indexOf('<', i);
          node.text = decodeEntities(xml.substring(i, end < 0 ? n : end));
        }
      }
    }
  }

  if (stack.length > 0) fail('Unclosed tag <' + stack[stack.length - 1].tag + '>');
  if (!root) fail('No root element');
  return root as XNode;
}
