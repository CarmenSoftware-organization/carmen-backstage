/**
 * Server-side image loading policy for report-render (Node only). A port of the Rust CLI's
 * (carmen-report-designer crates/report-cli/src/main.rs, incl. 7ca94b7 / f996e9b):
 *   - data: URIs are decoded locally; their exact decoded size is checked before decoding.
 *   - http(s) is fetched only from hosts passed with --allow-image-host (exact, case-insensitive).
 *     The host is resolved here and refused if ANY address is non-public; the connection is pinned
 *     to the checked address (no DNS-rebinding window). No redirects, no proxy, no credentials in
 *     the URL, a per-request timeout capped by an overall budget, and a per-run remote count.
 *   - anything else (file paths, relative URLs, other schemes) is never loaded.
 */
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

const FETCH_TIMEOUT_MS = 10_000;

// ─── addresses ───────────────────────────────────────────────────

function v4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const o = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return o.every((n) => n >= 0 && n <= 255) ? o : null;
}

export function isBlockedV4(o: number[]): boolean {
  return (
    o[0] === 127 || // loopback
    o[0] === 10 ||
    (o[0] === 172 && o[1] >= 16 && o[1] <= 31) ||
    (o[0] === 192 && o[1] === 168) || // private
    (o[0] === 169 && o[1] === 254) || // link-local
    o[0] === 0 || // 0.0.0.0/8 (incl. unspecified)
    (o[0] === 255 && o[1] === 255 && o[2] === 255 && o[3] === 255) || // broadcast
    (o[0] >= 224 && o[0] <= 239) || // multicast
    (o[0] === 100 && (o[1] & 0xc0) === 64) || // CGNAT 100.64.0.0/10
    (o[0] === 192 && o[1] === 0 && o[2] === 0) || // 192.0.0.0/24
    (o[0] === 198 && (o[1] & 0xfe) === 18) || // benchmarking 198.18.0.0/15
    o[0] >= 240 // reserved
  );
}

/** Eight 16-bit segments of an IPv6 address (handles "::" and a trailing dotted IPv4). */
function v6Segments(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  let tail: number[] = [];
  const lastColon = s.lastIndexOf(":");
  const maybeV4 = s.slice(lastColon + 1);
  if (maybeV4.includes(".")) {
    const o = v4Octets(maybeV4);
    if (!o) return null;
    tail = [(o[0] << 8) | o[1], (o[2] << 8) | o[3]];
    // the dotted tail fills the last two segments: hold both slots while "::" is expanded
    s = s.slice(0, lastColon + 1) + "0:0";
  }
  const [head, rest] = s.split("::");
  const parse = (x: string) => (x === "" ? [] : x.split(":").map((h) => parseInt(h, 16)));
  const a = parse(head);
  let segs: number[];
  if (rest === undefined) segs = a;
  else {
    const b = parse(rest);
    segs = [...a, ...Array(8 - a.length - b.length).fill(0), ...b];
  }
  if (tail.length) segs = [...segs.slice(0, 6), ...tail];
  return segs.length === 8 && segs.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? segs : null;
}

const embeddedV4 = (hi: number, lo: number) => [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];

/** True for addresses a server-side renderer must never connect to (unparseable = blocked). */
export function isBlockedIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) {
    const o = v4Octets(ip);
    return !o || isBlockedV4(o);
  }
  if (kind !== 6) return true;
  const s = v6Segments(ip);
  if (!s) return true;
  // IPv4-mapped ::ffff:a.b.c.d
  if (s.slice(0, 5).every((x) => x === 0) && s[5] === 0xffff) return isBlockedV4(embeddedV4(s[6], s[7]));
  // IPv4-compatible ::a.b.c.d (also covers :: and ::1)
  if (s.slice(0, 6).every((x) => x === 0)) return isBlockedV4(embeddedV4(s[6], s[7]));
  // 6to4 2002::/16
  if (s[0] === 0x2002) return isBlockedV4(embeddedV4(s[1], s[2]));
  // Teredo 2001:0::/32: bit-inverted client IPv4 in the last 32 bits, server IPv4 in bits 32..64
  if (s[0] === 0x2001 && s[1] === 0) {
    return isBlockedV4(embeddedV4(~s[6] & 0xffff, ~s[7] & 0xffff)) || isBlockedV4(embeddedV4(s[2], s[3]));
  }
  // NAT64 64:ff9b::/96
  if (s[0] === 0x64 && s[1] === 0xff9b && s.slice(2, 6).every((x) => x === 0)) return isBlockedV4(embeddedV4(s[6], s[7]));
  return (
    (s[0] & 0xff00) === 0xff00 || // multicast
    (s[0] & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (s[0] & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (s[0] & 0xffc0) === 0xfec0 // deprecated site-local fec0::/10
  );
}

// ─── data: URIs ──────────────────────────────────────────────────

function percentDecode(s: string): Uint8Array {
  const out: number[] = [];
  const bytes = new TextEncoder().encode(s);
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x25 && i + 2 < bytes.length) {
      const hex = String.fromCharCode(bytes[i + 1], bytes[i + 2]);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        out.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    out.push(b);
  }
  return Uint8Array.from(out);
}

const isSpace = (b: number) => b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0c || b === 0x0d;

export function decodeDataUri(src: string, max: number): Uint8Array {
  const rest = src.slice("data:".length);
  const comma = rest.indexOf(",");
  if (comma < 0) throw new Error("malformed data URI (no comma)");
  const meta = rest.slice(0, comma);
  const payload = percentDecode(rest.slice(comma + 1));
  const isB64 = meta.split(";").some((p) => p.toLowerCase() === "base64");
  let exact: number;
  if (isB64) {
    let n = 0;
    let pad = 0;
    for (let i = 0; i < payload.length; i++) {
      const b = payload[i];
      if (isSpace(b)) continue;
      if (b === 0x3d) pad++;
      else {
        n += 1 + pad;
        pad = 0;
      }
    }
    exact = Math.floor(n / 4) * 3 + (n % 4 === 2 ? 1 : n % 4 === 3 ? 2 : 0);
  } else {
    exact = payload.length;
  }
  if (exact > max) throw new Error(`data URI decodes to more than the ${max}-byte image limit`);
  let bytes: Uint8Array;
  if (isB64) {
    const cleaned = new TextDecoder().decode(payload).replace(/\s+/g, "").replace(/=+$/, "");
    if (!/^[A-Za-z0-9+/]*$/.test(cleaned) || cleaned.length % 4 === 1) throw new Error("invalid base64 in data URI");
    bytes = Uint8Array.from(Buffer.from(cleaned, "base64"));
  } else {
    bytes = payload;
  }
  if (bytes.length > max) throw new Error(`data URI decodes to more than the ${max}-byte image limit`);
  return bytes;
}

// ─── logging ─────────────────────────────────────────────────────

/** Scheme + host + path only: userinfo, query and fragment (signed-URL tokens) are dropped. */
export function redact(src: string): string {
  if (src.slice(0, 5).toLowerCase() === "data:") return `data: URI (${src.length} chars)`;
  const cutAt = src.search(/[?#]/);
  const cut = cutAt < 0 ? src.length : cutAt;
  let base = src.slice(0, cut);
  const i = base.indexOf("://");
  if (i >= 0) {
    const after = i + 3;
    const slash = base.indexOf("/", after);
    const hostEnd = slash < 0 ? base.length : slash;
    const at = base.slice(after, hostEnd).lastIndexOf("@");
    if (at >= 0) base = base.slice(0, after) + base.slice(after + at + 1);
  }
  if (Array.from(base).length > 80) base = Array.from(base).slice(0, 80).join("") + "...";
  return cut < src.length ? `${base}?<redacted>` : base;
}

// ─── http(s) ─────────────────────────────────────────────────────

export interface FetchPolicy {
  allowedHosts: string[];
  /** Epoch ms after which no further fetch starts. */
  deadline: number;
}

export function fetchHttp(policy: FetchPolicy, src: string, max: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    let url: URL;
    try {
      url = new URL(src);
    } catch {
      reject(new Error("invalid URL"));
      return;
    }
    if (url.username || url.password || /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*@/i.test(src)) {
      reject(new Error("URLs with credentials are not allowed"));
      return;
    }
    const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
    if (!policy.allowedHosts.includes(host)) {
      reject(new Error(`remote host "${host}" is not allowed (use --allow-image-host)`));
      return;
    }
    const remaining = policy.deadline - Date.now();
    if (remaining <= 0) {
      reject(new Error("overall fetch time budget exhausted"));
      return;
    }
    const client = url.protocol === "https:" ? https : url.protocol === "http:" ? http : null;
    if (!client) {
      reject(new Error("unsupported scheme"));
      return;
    }
    // an IP literal host never goes through `lookup`: check it before connecting
    if (isIP(host) && isBlockedIp(host)) {
      reject(new Error(`host is a non-public address (${host}), refused`));
      return;
    }
    const timeout = Math.min(FETCH_TIMEOUT_MS, remaining);
    let settled = false;
    // total time for this request (the Rust CLI's timeout_global), not just socket idle time
    const timer: { total?: ReturnType<typeof setTimeout> } = {};
    const fail = (e: Error) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer.total);
        reject(e);
      }
    };
    const req = client.get(
      url,
      {
        agent: false, // no keep-alive pool, no proxy
        timeout,
        // every address the name resolves to must be public; connect to the checked one
        lookup: (hostname, options, cb) => {
          lookup(hostname, { all: true }, (err, addrs) => {
            if (err) return cb(err, "", 0);
            const list = addrs as { address: string; family: number }[];
            if (list.length === 0) return cb(new Error("host not found"), "", 0);
            const bad = list.find((a) => isBlockedIp(a.address));
            if (bad) return cb(new Error(`host resolves to a non-public address (${bad.address}), refused`), "", 0);
            if ((options as { all?: boolean }).all) (cb as unknown as (e: null, a: typeof list) => void)(null, list);
            else cb(null, list[0].address, list[0].family);
          });
        },
      },
      (res) => {
        // redirects are not followed: a 3xx is a failure, not an image
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          fail(new Error(`HTTP ${res.statusCode} (redirects are not followed)`));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > max) {
            req.destroy();
            fail(new Error(`response larger than the ${max}-byte image limit`));
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer.total);
          resolve(Uint8Array.from(Buffer.concat(chunks)));
        });
        res.on("error", fail);
      },
    );
    timer.total = setTimeout(() => {
      req.destroy();
      fail(new Error(`timed out after ${timeout} ms`));
    }, timeout);
    req.on("timeout", () => {
      req.destroy();
      fail(new Error(`timed out after ${timeout} ms`));
    });
    req.on("error", fail);
  });
}
