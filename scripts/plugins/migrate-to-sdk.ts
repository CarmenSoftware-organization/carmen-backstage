/**
 * Rewrites a plugin's host imports to @carmen/backstage-plugin-sdk. See docs/plugin-sdk.md.
 *
 *   bun run plugin:migrate-sdk <folder>
 *
 *   import Layout from '../../../components/Layout';
 *   import { Button } from '../../../components/ui/button';
 *   import type { AiProvider } from '../../../types';
 * →
 *   import { Layout, Button } from '@carmen/backstage-plugin-sdk/ui';
 *   import type { AiProvider } from '@carmen/backstage-plugin-sdk/types';
 *
 * Local names are kept (`import { buLicenseStatus as licenseStatus }`), so no other line changes.
 * A host symbol the SDK does not export is reported and its import is left alone: add it to the
 * SDK (a minor SDK_VERSION bump) and run again. `vi.mock()` paths in tests are not touched — they
 * still mock the host module the SDK re-exports. Then remove the folder from sdk-legacy.json.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { SDK_PACKAGE } from './build-plugin';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'src');
const SDK_DIR = path.join(SRC, 'sdk');

const config = ts.parseJsonConfigFileContent(
  ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), ts.sys.readFile).config,
  ts.sys,
  ROOT,
);

function resolveFile(spec: string, from: string): string | null {
  const r = ts.resolveModuleName(spec, from, config.options, ts.sys).resolvedModule;
  return r && !r.isExternalLibraryImport ? path.resolve(r.resolvedFileName) : null;
}

interface SdkExport {
  sub: string; // '' for the root
  name: string;
}

/** host file → imported name → where the SDK exports it. `*` = every name (export type *). */
export function sdkExports(): Map<string, Map<string, SdkExport>> {
  const map = new Map<string, Map<string, SdkExport>>();
  for (const f of readdirSync(SDK_DIR).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))) {
    const file = path.join(SDK_DIR, f);
    const sub = f === 'index.ts' ? '' : f.replace(/\.ts$/, '');
    const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    for (const st of sf.statements) {
      if (!ts.isExportDeclaration(st) || !st.moduleSpecifier || !ts.isStringLiteral(st.moduleSpecifier)) continue;
      const target = resolveFile(st.moduleSpecifier.text, file);
      if (!target || target.startsWith(SDK_DIR + path.sep)) continue;
      const names = map.get(target) ?? new Map<string, SdkExport>();
      map.set(target, names);
      if (!st.exportClause) {
        if (!names.has('*')) names.set('*', { sub, name: '*' });
      } else if (ts.isNamedExports(st.exportClause)) {
        for (const e of st.exportClause.elements) {
          const imported = (e.propertyName ?? e.name).text;
          if (!names.has(imported)) names.set(imported, { sub, name: e.name.text });
        }
      }
    }
  }
  return map;
}

/**
 * Where the SDK exports `name` of host file `file`. Follows `export { name } from './x'` in core
 * (a name the SDK takes from the file that defines it, reached here through a re-export).
 */
function lookup(sdk: Map<string, Map<string, SdkExport>>, file: string, name: string, depth = 0): SdkExport | undefined {
  const names = sdk.get(file);
  const hit = names?.get(name) ?? (name !== 'default' ? names?.get('*') : undefined);
  if (hit || depth > 3) return hit;
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  for (const st of sf.statements) {
    if (!ts.isExportDeclaration(st) || !st.moduleSpecifier || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const from = resolveFile(st.moduleSpecifier.text, file);
    if (!from) continue;
    if (!st.exportClause) {
      const r = lookup(sdk, from, name, depth + 1);
      if (r) return r;
    } else if (ts.isNamedExports(st.exportClause)) {
      const e = st.exportClause.elements.find((x) => x.name.text === name);
      if (e) return lookup(sdk, from, (e.propertyName ?? e.name).text, depth + 1);
    }
  }
  return undefined;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    if (n === '.git' || n === 'node_modules') return [];
    const full = path.join(dir, n);
    return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(n) ? [full] : [];
  });
}

interface Binding {
  text: string;
  typeOnly: boolean;
}

export function migrateFile(file: string, pluginDir: string, sdk: Map<string, Map<string, SdkExport>>) {
  const code = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const problems: string[] = [];
  const groups = new Map<string, Binding[]>();
  const removed: ts.ImportDeclaration[] = [];

  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const spec = st.moduleSpecifier.text;
    if (!spec.startsWith('.') && !spec.startsWith('@/')) continue;
    const target = resolveFile(spec, file);
    if (!target || !target.startsWith(SRC + path.sep) || target.startsWith(pluginDir + path.sep)) continue;
    const clause = st.importClause;
    const where = `${path.relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(st.getStart()).line + 1}`;
    if (!clause) {
      problems.push(`${where} side-effect import of ${spec}`);
      continue;
    }
    const names = sdk.get(target);
    const wanted: { imported: string; local: string; typeOnly: boolean }[] = [];
    if (clause.name) wanted.push({ imported: 'default', local: clause.name.text, typeOnly: clause.isTypeOnly });
    if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
      problems.push(`${where} \`import * as\` from ${spec}: import the names you use`);
      continue;
    }
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const e of clause.namedBindings.elements) {
        wanted.push({ imported: (e.propertyName ?? e.name).text, local: e.name.text, typeOnly: clause.isTypeOnly || e.isTypeOnly });
      }
    }
    const mapped = wanted.map((w) => {
      const hit = lookup(sdk, target, w.imported);
      return hit && { ...w, sub: hit.sub, exported: hit.name === '*' ? w.imported : hit.name };
    });
    const missing = wanted.filter((_, i) => !mapped[i]);
    if (missing.length) {
      problems.push(`${where} the SDK does not export ${missing.map((m) => m.imported).join(', ')} from ${path.relative(SRC, target)}`);
      continue;
    }
    for (const m of mapped) {
      const list = groups.get(m!.sub) ?? [];
      groups.set(m!.sub, list);
      const text = m!.exported === m!.local ? m!.local : `${m!.exported} as ${m!.local}`;
      if (!list.some((b) => b.text === text)) list.push({ text, typeOnly: m!.typeOnly });
      else if (!m!.typeOnly) list.find((b) => b.text === text)!.typeOnly = false;
    }
    removed.push(st);
  }

  if (!removed.length) return { changed: false, problems };

  // existing SDK imports in the file join the new ones
  const existing = sf.statements.filter(
    (st): st is ts.ImportDeclaration =>
      ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) &&
      (st.moduleSpecifier.text === SDK_PACKAGE || st.moduleSpecifier.text.startsWith(SDK_PACKAGE + '/')) &&
      !!st.importClause && !st.importClause.name && !!st.importClause.namedBindings && ts.isNamedImports(st.importClause.namedBindings),
  );
  for (const st of existing) {
    const sub = (st.moduleSpecifier as ts.StringLiteral).text.slice(SDK_PACKAGE.length + 1);
    const list = groups.get(sub) ?? [];
    groups.set(sub, list);
    for (const e of (st.importClause!.namedBindings as ts.NamedImports).elements) {
      const text = e.propertyName ? `${e.propertyName.text} as ${e.name.text}` : e.name.text;
      if (!list.some((b) => b.text === text)) list.push({ text, typeOnly: st.importClause!.isTypeOnly || e.isTypeOnly });
    }
    removed.push(st);
  }

  const order = ['', 'ui', 'hooks', 'api', 'utils', 'tenancy', 'i18n', 'pages', 'types'];
  const rank = (sub: string) => (order.includes(sub) ? order.indexOf(sub) : order.length);
  const subs = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const lines = subs.map((sub) => {
    const list = groups.get(sub)!;
    const from = sub ? `${SDK_PACKAGE}/${sub}` : SDK_PACKAGE;
    const allType = list.every((b) => b.typeOnly);
    const parts = list.map((b) => (!allType && b.typeOnly ? `type ${b.text}` : b.text));
    const one = `import ${allType ? 'type ' : ''}{ ${parts.join(', ')} } from '${from}';`;
    if (one.length <= 100) return one;
    return `import ${allType ? 'type ' : ''}{\n${parts.map((p) => `  ${p},`).join('\n')}\n} from '${from}';`;
  });

  removed.sort((a, b) => a.getStart() - b.getStart());
  let out = '';
  let at = 0;
  removed.forEach((st, i) => {
    const start = st.getStart();
    let end = st.getEnd();
    if (code[end] === '\n') end++;
    out += code.slice(at, start);
    if (i === 0) out += lines.join('\n') + '\n';
    at = end;
  });
  out += code.slice(at);
  writeFileSync(file, out);
  return { changed: true, problems };
}

if (import.meta.main) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('usage: bun scripts/plugins/migrate-to-sdk.ts <folder>');
    process.exit(1);
  }
  const dir = path.join(SRC, 'plugins', folder);
  const sdk = sdkExports();
  let changed = 0;
  const problems: string[] = [];
  for (const f of walk(dir)) {
    const r = migrateFile(f, dir, sdk);
    if (r.changed) changed++;
    problems.push(...r.problems);
  }
  console.log(`${folder}: ${changed} file(s) rewritten`);
  if (problems.length) {
    console.log(`${problems.length} import(s) left for you:`);
    for (const p of problems) console.log('  ' + p);
    process.exit(2);
  }
}
