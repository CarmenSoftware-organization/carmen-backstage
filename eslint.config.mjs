import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src');
const PLUGINS = path.join(SRC, 'plugins');
const SDK_LEGACY = JSON.parse(
  readFileSync(new URL('./scripts/plugins/sdk-legacy.json', import.meta.url), 'utf8'),
).legacy;

// plugin ต้องคุยกับ host ผ่าน @carmen/backstage-plugin-sdk เท่านั้น (docs/plugin-sdk.md)
// A plugin reaches the host only through @carmen/backstage-plugin-sdk: a host file imported by path
// becomes part of the plugin's contract, and a rename in core breaks every installed zip.
const pluginSdkOnly = {
  meta: {
    type: 'problem',
    messages: {
      host: 'A plugin imports the host only through @carmen/backstage-plugin-sdk — "{{source}}" is a host file (docs/plugin-sdk.md).',
    },
    schema: [],
  },
  create(context) {
    const file = context.filename;
    if (!file.startsWith(PLUGINS + path.sep)) return {};
    const folder = path.relative(PLUGINS, file).split(path.sep)[0];
    const dir = path.join(PLUGINS, folder);
    if (!existsSync(path.join(dir, 'plugin.ts')) || SDK_LEGACY.includes(folder)) return {};
    const check = (node) => {
      const source = node.source;
      if (!source || source.type !== 'Literal' || typeof source.value !== 'string') return;
      const spec = source.value;
      let target = null;
      if (spec.startsWith('@/')) target = path.join(SRC, spec.slice(2));
      else if (spec.startsWith('.')) target = path.resolve(path.dirname(file), spec);
      if (!target || target === dir || target.startsWith(dir + path.sep)) return;
      if (target === SRC || target.startsWith(SRC + path.sep)) {
        context.report({ node: source, messageId: 'host', data: { source: spec } });
      }
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

// แปลงหนึ่งต่อหนึ่งจากบล็อก `eslintConfig` ที่เคยอยู่ใน package.json
// กฎทุกข้อและค่า severity ทุกตัวต้องเหมือนเดิมเป๊ะ — ดูสเปกหัวข้อ 4
export default [
  // ป้องกันไม่ให้ base config ทั้ง 5 ตัวด้านล่าง (ไม่มี `files` restriction) ไหลไป lint
  // เอาต์พุต build / ไฟล์ helper นอก src/ เวลามีคนเรียก `eslint .` ตรง ๆ (เช่น editor extension)
  // — วันนี้ไม่มี script ไหนเรียกแบบไม่มี glob เลย แต่กันไว้เผื่ออนาคต
  { ignores: ['build/**', 'coverage/**', 'dist/**'] },
  js.configs.recommended,
  ...tsPlugin.configs['flat/recommended'],
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  jsxA11y.flatConfigs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    plugins: { 'react-hooks': reactHooks, carmen: { rules: { 'plugin-sdk-only': pluginSdkOnly } } },
    rules: {
      'carmen/plugin-sdk-only': 'error',
      // ค่าเดิมจาก plugin:react-hooks/recommended ของ v4 — v7 ไม่มี preset ที่ให้แค่สองกฎนี้
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^(_|React$)' },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
    },
  },
  // Report Designer (copied from carmen-report-designer): a pointer-driven canvas editor whose
  // drag surfaces, inline editors and band rows are deliberately non-native elements. Its own
  // keyboard model lives in useDragEngine / Ribbon shortcuts. Rewriting them to satisfy these
  // rules would change editor behaviour, so they are off for this folder only.
  {
    files: ['src/plugins/reporting/carmenReportDesigner/**/*.{ts,tsx}'],
    rules: {
      'jsx-a11y/no-static-element-interactions': 'off',
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/interactive-supports-focus': 'off',
      'jsx-a11y/no-noninteractive-tabindex': 'off',
      'jsx-a11y/no-autofocus': 'off',
      'jsx-a11y/label-has-associated-control': 'off',
    },
  },
  // The report engine also runs in Node as micro-report's report-render.mjs: no DOM, no React,
  // no designer UI. A browser-only call here breaks server rendering, not the build.
  {
    files: ['src/plugins/reporting/carmenReportDesigner/engine/**/*.ts', 'src/plugins/reporting/carmenReportDesigner/cli/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'HTMLElement', 'Image', 'HTMLCanvasElement', 'OffscreenCanvas'].map((name) => ({
          name,
          message: 'The report engine runs in Node too (report-render): no DOM.',
        })),
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-dom', 'react/*', 'html2canvas', 'jsbarcode'], message: 'The report engine runs in Node too: no React / DOM libraries.' },
            { group: ['**/lib/**', '**/lib', '**/components/**', '**/hooks/**', '**/pages/**', '@/*'], message: 'Engine code must not import designer UI or app code.' },
          ],
        },
      ],
    },
  },
];
