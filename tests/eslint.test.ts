import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { mergeConfig } from 'vitest/config';
import { createEslintConfig } from '../src/eslint/index.js';
import eslintNext from '../src/eslint/next/index.js';
import eslintNextTypeChecked from '../src/eslint/next/type-checked/index.js';
import {
  eslintBrowserJs,
  eslintBrowserTs,
  eslintBrowserTsTypeChecked,
  eslintBunJs,
  eslintBunTs,
  eslintBunTsTypeChecked,
  eslintExpo,
  eslintExpoTypeChecked,
  eslintJest,
  eslintJs,
  eslintNodeJs,
  eslintNodeTs,
  eslintNodeTsTypeChecked,
  eslintReactJsx,
  eslintReactNativeJsx,
  eslintReactNativeTsx,
  eslintReactNativeTsxTypeChecked,
  eslintReactTsx,
  eslintReactTsxTypeChecked,
  eslintTs,
  eslintTsTypeChecked,
  eslintVitest,
  prettierConfig,
} from '../src/index.js';
import sharedVitestConfig from '../src/test/vitest.config.js';

const presets = [
  eslintBrowserJs,
  eslintBrowserTs,
  eslintBrowserTsTypeChecked,
  eslintBunJs,
  eslintBunTs,
  eslintBunTsTypeChecked,
  eslintExpo,
  eslintExpoTypeChecked,
  eslintJest,
  eslintJs,
  eslintNext,
  eslintNextTypeChecked,
  eslintNodeJs,
  eslintNodeTs,
  eslintNodeTsTypeChecked,
  eslintReactJsx,
  eslintReactNativeJsx,
  eslintReactNativeTsx,
  eslintReactNativeTsxTypeChecked,
  eslintReactTsx,
  eslintReactTsxTypeChecked,
  eslintTs,
  eslintTsTypeChecked,
  eslintVitest,
];

describe('public configuration exports', () => {
  it('exports every ESLint preset as a non-empty flat config', () => {
    for (const preset of presets) {
      expect(preset).toBeInstanceOf(Array);
      expect(preset.length).toBeGreaterThan(0);
    }
  });

  it.each([
    ['JSX', eslintReactNativeJsx],
    ['TSX', eslintReactNativeTsx],
    ['type-checked TSX', eslintReactNativeTsxTypeChecked],
  ])('configures the React Native %s runtime without broad environment globals', (_, config) => {
    const configuredGlobals = Object.assign(
      {},
      ...config.map((entry) => entry.languageOptions?.globals ?? {}),
    );

    expect(configuredGlobals).toHaveProperty('__DEV__');
    expect(configuredGlobals).toHaveProperty('fetch');
    expect(configuredGlobals).toHaveProperty('process');
    expect(configuredGlobals).not.toHaveProperty('document');
    expect(configuredGlobals).not.toHaveProperty('__dirname');
  });

  it.each([
    ['JSX', eslintReactNativeJsx],
    ['TSX', eslintReactNativeTsx],
    ['type-checked TSX', eslintReactNativeTsxTypeChecked],
  ])('enables the complete recommended React Hooks rules for React Native %s', (_, config) => {
    const nativeConfig = config.find((entry) =>
      entry.name?.startsWith('super-configs/react-native'),
    );

    expect(nativeConfig?.rules?.['react-hooks/rules-of-hooks']).toBe('error');
    expect(nativeConfig?.rules?.['react-hooks/immutability']).toBe('error');
    expect(nativeConfig?.plugins).not.toHaveProperty('jsx-a11y');
  });

  it('accepts native globals and function component declarations', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: eslintReactNativeTsx,
    });
    const [result] = await eslint.lintText(
      [
        "import { View } from 'react-native';",
        'export default function Screen() {',
        '  if (__DEV__) {',
        '    console.log(fetch);',
        '  }',
        '  return <View />;',
        '}',
      ].join('\n'),
      { filePath: 'src/Screen.native.tsx' },
    );

    expect(result.messages).toEqual([]);
  });

  it('rejects browser-only globals and React Native deep imports', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: eslintReactNativeJsx,
    });
    const [result] = await eslint.lintText(
      [
        "import View from 'react-native/Libraries/Components/View/View';",
        'export const Screen = () => <View title={document.title} />;',
      ].join('\n'),
      { filePath: 'src/Screen.android.jsx' },
    );

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-imports', severity: 2 }),
        expect.objectContaining({ ruleId: 'no-undef', severity: 2 }),
      ]),
    );
  });

  it('enables project-service rules for type-checked React Native', () => {
    expect(
      eslintReactNativeTsxTypeChecked.some(
        (entry) => entry.languageOptions?.parserOptions?.projectService === true,
      ),
    ).toBe(true);
    expect(
      eslintReactNativeTsxTypeChecked.some(
        (entry) => entry.rules?.['@typescript-eslint/no-floating-promises'] === 'error',
      ),
    ).toBe(true);
    expect(
      eslintReactNativeTsxTypeChecked.every((entry) => entry.files?.includes('**/*.tsx')),
    ).toBe(true);
  });

  it('enables project-service rules for type-checked React', () => {
    expect(
      eslintReactTsxTypeChecked.some(
        (entry) => entry.languageOptions?.parserOptions?.projectService === true,
      ),
    ).toBe(true);
    expect(
      eslintReactTsxTypeChecked.some(
        (entry) => entry.rules?.['@typescript-eslint/no-floating-promises'] === 'error',
      ),
    ).toBe(true);
    expect(eslintReactTsxTypeChecked.every((entry) => entry.files?.includes('**/*.tsx'))).toBe(
      true,
    );
  });

  it.each(['src/App.jsx', 'src/App.js'])(
    'lints %s with the React JSX preset without extra file globs',
    async (filePath) => {
      const eslint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: [...eslintReactJsx, { settings: { react: { version: '19.0' } } }],
      });
      const [result] = await eslint.lintText(
        'export const App = ({ count }) => (count == 1 ? <main /> : null);\n',
        { filePath },
      );

      expect(result.messages).toEqual([expect.objectContaining({ ruleId: 'eqeqeq', severity: 2 })]);
    },
  );

  it('configures Expo globals, rules, and Node.js Metro files', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: eslintExpo,
    });
    const appConfig = await eslint.calculateConfigForFile('src/App.tsx');
    const metroConfig = await eslint.calculateConfigForFile('metro.config.js');

    expect(appConfig.plugins).toHaveProperty('expo');
    expect(appConfig.languageOptions.globals).toHaveProperty('__DEV__');
    expect(appConfig.languageOptions.globals).toHaveProperty('window');
    expect(appConfig.languageOptions.globals).not.toHaveProperty('__dirname');
    expect(appConfig.rules['expo/no-env-var-destructuring']).toEqual([2]);
    expect(metroConfig.languageOptions.globals).toHaveProperty('__dirname');
  });

  it('enables project-service rules for type-checked Expo TypeScript', () => {
    const typeScriptConfig = eslintExpoTypeChecked.find(
      (entry) => entry.name === 'super-configs/expo-ts-type-checked',
    );

    expect(typeScriptConfig?.languageOptions?.parserOptions?.projectService).toBe(true);
    expect(typeScriptConfig?.rules?.['@typescript-eslint/no-floating-promises']).toBe('error');
    expect(typeScriptConfig?.files).toContain('**/*.tsx');
  });

  it('configures Next.js Core Web Vitals and TypeScript rules', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: eslintNext,
    });
    const compatibilityEslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: [
        ...eslintNext,
        {
          settings: { react: { version: '19.0' } },
          rules: { '@next/next/no-html-link-for-pages': 'off' },
        },
      ],
    });
    const appConfig = await eslint.calculateConfigForFile('app/page.tsx');
    const [result] = await compatibilityEslint.lintText(
      "export const Page = () => <img src='/hero.png' alt='Hero' />;\n",
      { filePath: 'app/page.tsx' },
    );

    expect(appConfig.plugins).toHaveProperty('@next/next');
    expect(appConfig.plugins).toHaveProperty('@typescript-eslint');
    expect(appConfig.rules['@next/next/no-html-link-for-pages']).toEqual([2]);
    expect(appConfig.rules['@typescript-eslint/no-unused-vars']).toEqual([
      1,
      { argsIgnorePattern: '^_' },
    ]);
    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: '@next/next/no-img-element', severity: 1 }),
      ]),
    );
  });

  it('enables project-service rules for type-checked Next.js TypeScript', () => {
    const typeScriptConfig = eslintNextTypeChecked.find(
      (entry) => entry.name === 'super-configs/next-ts-type-checked',
    );

    expect(typeScriptConfig?.languageOptions?.parserOptions?.projectService).toBe(true);
    expect(typeScriptConfig?.rules?.['@typescript-eslint/no-floating-promises']).toBe('error');
    expect(typeScriptConfig?.files).toContain('**/*.tsx');
  });

  it('exports the legacy Prettier configuration', () => {
    expect(prettierConfig).toMatchObject({
      printWidth: 100,
      singleQuote: true,
    });
  });

  it('re-exports the shared Vitest configuration', () => {
    expect(sharedVitestConfig).toMatchObject({
      test: {
        globals: true,
        environment: 'node',
        coverage: {
          provider: 'v8',
          include: ['src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
          reporter: ['text', 'json', 'html'],
        },
      },
    });
  });

  it('adds consumer coverage globs to the shared Vitest defaults', () => {
    const config = mergeConfig(sharedVitestConfig, {
      test: { coverage: { include: ['lib/**/*.js'], exclude: ['src/generated/**'] } },
    });

    expect(config.test?.coverage?.include).toEqual([
      'src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}',
      'lib/**/*.js',
    ]);
    expect(config.test?.coverage?.exclude).toEqual(['src/generated/**']);
  });
});

describe('createEslintConfig', () => {
  it('creates the default Node.js TypeScript preset', () => {
    const config = createEslintConfig();
    const customConfig = config.at(-1);

    expect(customConfig?.name).toBe('super-configs/node-ts');
    expect(customConfig?.languageOptions?.globals).toHaveProperty('process');
    expect(customConfig?.languageOptions?.parserOptions).toBeUndefined();
  });

  it.each([
    ['browser', 'window'],
    ['bun', 'Bun'],
    ['node', 'process'],
  ] as const)('creates a JavaScript preset for the %s runtime', (runtime, globalName) => {
    const config = createEslintConfig({ runtime, language: 'js' });
    const customConfig = config.at(-1);

    expect(customConfig?.name).toBe(`super-configs/${runtime}-js`);
    expect(customConfig?.languageOptions?.globals).toHaveProperty(globalName);
  });

  it('creates a type-checked preset scoped to TypeScript files', () => {
    const config = createEslintConfig({ runtime: 'browser', typeChecked: true });
    const customConfig = config.at(-1);

    expect(customConfig?.name).toBe('super-configs/browser-ts-type-checked');
    expect(customConfig?.files).toEqual(['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts']);
    expect(customConfig?.languageOptions?.parserOptions).toEqual({ projectService: true });
    expect(config.slice(0, -1).every((item) => item.files !== undefined)).toBe(true);
  });

  it('places ignores before the preset and overrides after it', () => {
    const override = { name: 'consumer/override', rules: { eqeqeq: 'off' as const } };
    const config = createEslintConfig({
      ignores: ['generated/**'],
      overrides: [override],
    });

    expect(config[0]).toEqual({ name: 'super-configs/ignores', ignores: ['generated/**'] });
    expect(config.at(-1)).toBe(override);
  });

  it('rejects type-aware linting for JavaScript', () => {
    expect(() => createEslintConfig({ language: 'js', typeChecked: true } as never)).toThrowError(
      'typeChecked is only supported when language is "ts"',
    );
  });

  it.each([
    ['vitest', 'super-configs/vitest'],
    ['jest', 'super-configs/jest'],
  ] as const)('appends the %s companion preset', (testFramework, expectedName) => {
    const config = createEslintConfig({ testFramework });
    const companionConfig = config.at(-1);

    expect(companionConfig?.name).toBe(expectedName);
    expect(companionConfig?.files).toEqual([
      '**/*.test.{js,jsx,ts,tsx}',
      '**/*.spec.{js,jsx,ts,tsx}',
    ]);
    expect(config.some((item) => item.name === 'super-configs/node-ts')).toBe(true);
  });

  it('keeps overrides after the companion preset', () => {
    const override = { name: 'consumer/override', rules: { eqeqeq: 'off' as const } };
    const config = createEslintConfig({ testFramework: 'vitest', overrides: [override] });

    expect(config.at(-1)).toBe(override);
    expect(config.at(-2)?.name).toBe('super-configs/vitest');
  });

  it.each([
    ['ts', false, 'super-configs/react-tsx'],
    ['ts', true, 'super-configs/react-tsx-type-checked'],
    ['js', false, 'super-configs/react-jsx'],
  ] as const)(
    'replaces the base preset with React for %s and typeChecked=%s',
    (language, typeChecked, expectedName) => {
      const config = createEslintConfig({ language, react: true, typeChecked });

      expect(config.at(-1)?.name).toBe(expectedName);
      expect(config.some((item) => item.name?.startsWith('super-configs/node-'))).toBe(false);
    },
  );

  it.each([
    ['ts', false, 'super-configs/react-native-tsx'],
    ['ts', true, 'super-configs/react-native-tsx-type-checked'],
    ['js', false, 'super-configs/react-native-jsx'],
  ] as const)(
    'creates the React Native %s preset with typeChecked=%s',
    (language, typeChecked, expectedName) => {
      const config = createEslintConfig({ language, reactNative: true, typeChecked });

      expect(config.at(-1)?.name).toBe(expectedName);
      expect(config.some((item) => item.name?.startsWith('super-configs/node-'))).toBe(false);
    },
  );

  it.each([
    [false, 'super-configs/next-ts'],
    [true, 'super-configs/next-ts-type-checked'],
  ] as const)('creates the Next.js preset with typeChecked=%s', (typeChecked, expectedName) => {
    const config = createEslintConfig({ next: true, typeChecked });

    expect(config.at(-1)?.name).toBe(expectedName);
    expect(config.some((item) => item.name?.startsWith('super-configs/node-'))).toBe(false);
  });

  it.each([
    [false, 'super-configs/expo-ts'],
    [true, 'super-configs/expo-ts-type-checked'],
  ] as const)('creates the Expo preset with typeChecked=%s', (typeChecked, expectedName) => {
    const config = createEslintConfig({ expo: true, typeChecked });

    expect(config.at(-1)?.name).toBe(expectedName);
    expect(config.some((item) => item.name?.startsWith('super-configs/react-native-'))).toBe(false);
  });

  it.each([
    { next: true, react: true },
    { next: true, expo: true },
    { expo: true, react: true },
    { expo: true, reactNative: true },
    { react: true, reactNative: true },
  ])('rejects enabling multiple frameworks: %o', (options) => {
    expect(() => createEslintConfig(options)).toThrowError(
      'expo, next, react, and reactNative cannot be enabled together',
    );
  });

  it('combines React with a companion test preset', () => {
    const config = createEslintConfig({
      react: true,
      testFramework: 'jest',
      ignores: ['dist/**'],
    });

    expect(config[0]).toEqual({ name: 'super-configs/ignores', ignores: ['dist/**'] });
    expect(config.some((item) => item.name === 'super-configs/react-tsx')).toBe(true);
    expect(config.at(-1)?.name).toBe('super-configs/jest');
  });
});
