import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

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
    plugins: { 'react-hooks': reactHooks },
    rules: {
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
