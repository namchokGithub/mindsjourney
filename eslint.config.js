import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const UI_LIBRARIES = [
  'react',
  'react-dom',
  'react/*',
  'three',
  'three/*',
  'three-globe',
  '@react-three/*',
  'gsap',
];

/** Blocks imports of the given source folders and packages. */
const forbid = (folders, packages = []) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        ...folders.map((folder) => ({
          group: [`@/${folder}`, `@/${folder}/**`],
          message: 'See the module boundaries in CONTEXT.md.',
        })),
        ...(packages.length > 0
          ? [{ group: packages, message: 'See the module boundaries in CONTEXT.md.' }]
          : []),
      ],
    },
  ],
});

const OUTER = [
  'parser',
  'storage',
  'timeline',
  'statistics',
  'places',
  'import',
  'view',
  'globe',
  'share',
  'playback',
  'ui',
  'components',
  'copy',
];
const except = (...allowed) => OUTER.filter((folder) => !allowed.includes(folder));

export default defineConfig(
  globalIgnores(['dist', 'dev-dist', 'public', 'docs/sample']),
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    files: ['src/domain/**'],
    ignores: ['**/*.test.ts'],
    rules: forbid(OUTER, [...UI_LIBRARIES, 'dexie', 'dexie-react-hooks']),
  },
  {
    files: ['src/parser/**'],
    ignores: ['**/*.test.ts'],
    rules: forbid(except('parser'), [...UI_LIBRARIES, 'dexie', 'dexie-react-hooks']),
  },
  {
    files: ['src/timeline/**'],
    ignores: ['**/*.test.ts'],
    rules: forbid(except('timeline'), [...UI_LIBRARIES, 'dexie', 'dexie-react-hooks']),
  },
  {
    files: ['src/statistics/**'],
    ignores: ['**/*.test.ts'],
    rules: forbid(except('statistics'), [...UI_LIBRARIES, 'dexie', 'dexie-react-hooks']),
  },
  {
    files: ['src/places/**', 'src/storage/**'],
    ignores: ['**/*.test.ts'],
    rules: forbid(
      ['parser', 'timeline', 'statistics', 'import', 'view', 'globe', 'playback', 'ui'],
      UI_LIBRARIES,
    ),
  },
  { files: ['src/globe/**', 'src/share/**', 'src/ui/**'], rules: forbid(['parser']) },
  {
    // Three.js objects are mutable by design, and useFrame exists to change them.
    files: ['src/globe/**'],
    rules: { 'react-hooks/immutability': 'off' },
  },
);
