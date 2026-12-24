// Limits and style from docs/CONVENTIONS.md sections 1, 4 and 6.
const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

const MAX_CLASS_LINES = 200;

const classLines = {
  meta: { type: 'suggestion', schema: [], messages: { long: 'Class has {{n}} lines (max 200).' } },
  create(context) {
    const check = (node) => {
      const n = node.loc.end.line - node.loc.start.line + 1;
      if (n > MAX_CLASS_LINES) context.report({ node, messageId: 'long', data: { n } });
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
};

const noDefaultExport = {
  selector: 'ExportDefaultDeclaration',
  message: 'Named exports only (App.tsx and config files excepted).',
};
const noClock = [
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Use ClockPort.' },
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'Use ClockPort.',
  },
];

module.exports = defineConfig([
  expo,
  {
    ignores: [
      'android/**',
      'ios/**',
      'dist/**',
      'coverage/**',
      '.expo/**',
      '.results/**',
      'modules/*/android/build/**',
    ],
  },
  {
    plugins: { local: { rules: { 'class-lines': classLines } } },
    rules: {
      complexity: ['error', 10],
      'max-lines-per-function': ['error', 40],
      'max-params': ['error', 5],
      'max-lines': ['error', 300],
      'no-console': 'error',
      'no-warning-comments': ['error', { terms: ['todo(?!\\()', 'fixme'], location: 'anywhere' }],
      'local/class-lines': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', noDefaultExport, ...noClock] },
  },
  {
    files: ['src/adapters/system/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', noDefaultExport] },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: { 'max-lines-per-function': ['error', 80] },
  },
  {
    files: ['**/punMatches.ts', '**/generated/**'],
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' },
  },
]);
