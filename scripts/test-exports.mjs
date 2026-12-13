import { spawnSync } from 'node:child_process';
import {
  access,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};
const importDefault = async (specifier) => {
  const module = await import(specifier);

  assert(module.default, `${specifier} must export a default value`);

  return module.default;
};
const readJson = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));
const readText = async (path) => readFile(join(root, path), 'utf8');
const rootModule = await import('../lib/index.js');
const emittedModulePaths = (await readdir(join(root, 'lib'), { recursive: true })).filter(
  (path) => path.endsWith('.js') || path.endsWith('.d.ts'),
);

for (const path of emittedModulePaths) {
  const emittedModule = await readFile(join(root, 'lib', path), 'utf8');

  assert(
    !emittedModule.includes("'@/") && !emittedModule.includes('"@/'),
    `${path} must not expose source path aliases`,
  );
}

for (const name of [
  'eslintBrowserJs',
  'eslintBrowserTs',
  'eslintBrowserTsTypeChecked',
  'eslintBunJs',
  'eslintBunTs',
  'eslintBunTsTypeChecked',
  'eslintExpo',
  'eslintExpoTypeChecked',
  'eslintJest',
  'eslintJs',
  'eslintNodeJs',
  'eslintNodeTs',
  'eslintNodeTsTypeChecked',
  'eslintReactJsx',
  'eslintReactNativeJsx',
  'eslintReactNativeTsx',
  'eslintReactNativeTsxTypeChecked',
  'eslintReactTsx',
  'eslintReactTsxTypeChecked',
  'eslintTs',
  'eslintTsTypeChecked',
  'eslintVitest',
  'createEslintConfig',
  'prettierConfig',
]) {
  assert(rootModule[name], `root export ${name} is missing`);
}

const eslintFactoryModule = await import('super-configs/eslint');

assert(
  typeof eslintFactoryModule.createEslintConfig === 'function',
  'super-configs/eslint must export createEslintConfig',
);

for (const specifier of [
  '../lib/eslint/jest/index.js',
  '../lib/eslint/js/index.js',
  '../lib/eslint/expo/index.js',
  '../lib/eslint/expo/type-checked/index.js',
  '../lib/eslint/next/index.js',
  '../lib/eslint/next/type-checked/index.js',
  '../lib/eslint/react/jsx/index.js',
  '../lib/eslint/react-native/jsx/index.js',
  '../lib/eslint/react-native/tsx/index.js',
  '../lib/eslint/react-native/tsx-type-checked/index.js',
  '../lib/eslint/react/tsx/index.js',
  '../lib/eslint/react/tsx-type-checked/index.js',
  '../lib/eslint/ts/index.js',
  '../lib/eslint/vitest/index.js',
  '../lib/prettier/index.js',
  '../commitlint.config.js',
  '../jest.config.js',
  '../jest.expo.config.js',
  '../jest.react-native.config.js',
  '../vitest.config.js',
  '../stylelint.config.js',
]) {
  await importDefault(specifier);
}

for (const [specifier, preset] of [
  ['super-configs/jest/expo', 'jest-expo'],
  ['super-configs/jest/react-native', '@react-native/jest-preset'],
]) {
  const config = await importDefault(specifier);

  assert(config.preset === preset, `${specifier} must use ${preset}`);
  assert(config.transform === undefined, `${specifier} must leave transforms to its native preset`);
  assert(
    config.testMatch === undefined,
    `${specifier} must leave test discovery to its native preset`,
  );
}

for (const [specifier, expectedGlobal, excludedGlobal] of [
  ['super-configs/eslint/browser/js', 'window', 'process'],
  ['super-configs/eslint/browser/ts', 'window', 'process'],
  ['super-configs/eslint/browser/ts-type-checked', 'window', 'process'],
  ['super-configs/eslint/bun/js', 'Bun', 'window'],
  ['super-configs/eslint/bun/ts', 'Bun', 'window'],
  ['super-configs/eslint/bun/ts-type-checked', 'Bun', 'window'],
  ['super-configs/eslint/js', 'process', 'window'],
  ['super-configs/eslint/node/js', 'process', 'window'],
  ['super-configs/eslint/node/ts', 'process', 'window'],
  ['super-configs/eslint/node/ts-type-checked', 'process', 'window'],
  ['super-configs/eslint/react/jsx', 'window', 'process'],
  ['super-configs/eslint/react-native/jsx', '__DEV__', 'document'],
  ['super-configs/eslint/react-native/tsx', '__DEV__', 'document'],
  ['super-configs/eslint/react-native/tsx-type-checked', '__DEV__', 'document'],
  ['super-configs/eslint/ts', 'process', 'window'],
  ['super-configs/eslint/ts-type-checked', 'process', 'window'],
]) {
  const config = await importDefault(specifier);
  const configuredGlobals = Object.assign(
    {},
    ...config.map((entry) => entry.languageOptions?.globals ?? {}),
  );

  assert(expectedGlobal in configuredGlobals, `${specifier} must define ${expectedGlobal}`);
  assert(!(excludedGlobal in configuredGlobals), `${specifier} must not define ${excludedGlobal}`);
}

for (const [specifier, expectedGlobal, excludedGlobal] of [
  ['super-configs/eslint/jest', 'jest', 'vi'],
  ['super-configs/eslint/vitest', 'vi', 'jest'],
]) {
  const config = await importDefault(specifier);
  const configuredGlobals = Object.assign(
    {},
    ...config.map((entry) => entry.languageOptions?.globals ?? {}),
  );

  assert(expectedGlobal in configuredGlobals, `${specifier} must define ${expectedGlobal}`);
  assert(!(excludedGlobal in configuredGlobals), `${specifier} must not define ${excludedGlobal}`);
}

const browserJsFactoryConfig = eslintFactoryModule.createEslintConfig({
  runtime: 'browser',
  language: 'js',
  ignores: ['dist/**'],
  overrides: [{ name: 'consumer/override', rules: { eqeqeq: 'off' } }],
});
const browserJsFactoryGlobals = Object.assign(
  {},
  ...browserJsFactoryConfig.map((entry) => entry.languageOptions?.globals ?? {}),
);

assert(browserJsFactoryConfig[0]?.ignores?.includes('dist/**'), 'factory must prepend ignores');
assert(
  browserJsFactoryConfig.at(-1)?.name === 'consumer/override',
  'factory must append overrides',
);
assert('window' in browserJsFactoryGlobals, 'browser JS factory config must define window');
assert(
  !('process' in browserJsFactoryGlobals),
  'browser JS factory config must not define process',
);

const bunTypeCheckedFactoryConfig = eslintFactoryModule.createEslintConfig({
  runtime: 'bun',
  language: 'ts',
  typeChecked: true,
});
const bunTypeCheckedFactoryGlobals = Object.assign(
  {},
  ...bunTypeCheckedFactoryConfig.map((entry) => entry.languageOptions?.globals ?? {}),
);
const bunFactoryUsesProjectService = bunTypeCheckedFactoryConfig.some(
  (entry) => entry.languageOptions?.parserOptions?.projectService === true,
);

assert('Bun' in bunTypeCheckedFactoryGlobals, 'Bun TS factory config must define Bun');
assert(bunFactoryUsesProjectService, 'type-checked factory config must enable projectService');

try {
  eslintFactoryModule.createEslintConfig({ language: 'js', typeChecked: true });

  throw new Error('factory must reject type-checked JavaScript');
} catch (error) {
  assert(
    error instanceof TypeError &&
      error.message === 'typeChecked is only supported when language is "ts"',
    'factory must reject type-checked JavaScript',
  );
}

for (const [testFramework, expectedName, expectedGlobal] of [
  ['vitest', 'super-configs/vitest', 'expect'],
  ['jest', 'super-configs/jest', 'jest'],
]) {
  const companionFactoryConfig = eslintFactoryModule.createEslintConfig({ testFramework });
  const companionConfig = companionFactoryConfig.at(-1);

  assert(
    companionConfig?.name === expectedName,
    `factory testFramework "${testFramework}" must append ${expectedName}`,
  );
  assert(
    expectedGlobal in (companionConfig?.languageOptions?.globals ?? {}),
    `factory testFramework "${testFramework}" must define ${expectedGlobal}`,
  );
  assert(
    companionFactoryConfig.some((entry) => entry.name === 'super-configs/node-ts'),
    `factory testFramework "${testFramework}" must keep the runtime preset`,
  );
}

const reactFactoryConfig = eslintFactoryModule.createEslintConfig({
  react: true,
  testFramework: 'vitest',
});
const typeCheckedReactFactoryConfig = eslintFactoryModule.createEslintConfig({
  react: true,
  typeChecked: true,
});
const expoFactoryConfig = eslintFactoryModule.createEslintConfig({
  expo: true,
  typeChecked: true,
});
const nextFactoryConfig = eslintFactoryModule.createEslintConfig({
  next: true,
  typeChecked: true,
});

assert(
  reactFactoryConfig.some((entry) => entry.name === 'super-configs/react-tsx'),
  'factory react option must use the React TSX preset',
);
assert(
  typeCheckedReactFactoryConfig.some(
    (entry) => entry.name === 'super-configs/react-tsx-type-checked',
  ),
  'factory react option must use the type-checked React TSX preset',
);
assert(
  expoFactoryConfig.some((entry) => entry.name === 'super-configs/expo-ts-type-checked'),
  'factory expo option must use the type-checked Expo preset',
);
assert(
  !expoFactoryConfig.some((entry) => entry.name?.startsWith('super-configs/react-native-')),
  'factory expo option must not use the React Native preset',
);
assert(
  nextFactoryConfig.some((entry) => entry.name === 'super-configs/next-ts-type-checked'),
  'factory next option must use the type-checked Next.js preset',
);
assert(
  !nextFactoryConfig.some((entry) => entry.name?.startsWith('super-configs/node-')),
  'factory next option must not use a generic Node.js preset',
);

for (const [language, typeChecked, expectedName] of [
  ['js', false, 'super-configs/react-native-jsx'],
  ['ts', false, 'super-configs/react-native-tsx'],
  ['ts', true, 'super-configs/react-native-tsx-type-checked'],
]) {
  const reactNativeFactoryConfig = eslintFactoryModule.createEslintConfig({
    language,
    reactNative: true,
    typeChecked,
  });

  assert(
    reactNativeFactoryConfig.some((entry) => entry.name === expectedName),
    `factory React Native option must use ${expectedName}`,
  );
}

try {
  eslintFactoryModule.createEslintConfig({ next: true, react: true });

  throw new Error('factory must reject Next.js with React web');
} catch (error) {
  assert(
    error instanceof TypeError &&
      error.message === 'expo, next, react, and reactNative cannot be enabled together',
    'factory must reject Next.js with React web',
  );
}

const expoTypeCheckedConfig = await importDefault('super-configs/eslint/expo/type-checked');
const expoTypeCheckedEntry = expoTypeCheckedConfig.find(
  (entry) => entry.name === 'super-configs/expo-ts-type-checked',
);
const expoConfig = await importDefault('super-configs/eslint/expo');
const expoEslint = new ESLint({ overrideConfigFile: true, overrideConfig: expoConfig });
const expoAppConfig = await expoEslint.calculateConfigForFile('src/App.tsx');
const expoMetroConfig = await expoEslint.calculateConfigForFile('metro.config.js');

assert('expo' in expoAppConfig.plugins, 'Expo preset must load the official Expo plugin');
assert('__DEV__' in expoAppConfig.languageOptions.globals, 'Expo preset must define __DEV__');
assert('window' in expoAppConfig.languageOptions.globals, 'Expo preset must define web globals');
assert(
  !('__dirname' in expoAppConfig.languageOptions.globals),
  'Expo app files must not receive Node.js-only globals',
);
assert(
  '__dirname' in expoMetroConfig.languageOptions.globals,
  'Expo preset must define Node.js globals for metro.config.js',
);

assert(
  expoTypeCheckedEntry?.languageOptions?.parserOptions?.projectService === true,
  'type-checked Expo preset must enable projectService',
);
assert(
  expoTypeCheckedEntry?.rules?.['@typescript-eslint/no-floating-promises'] === 'error',
  'type-checked Expo preset must enable type-aware rules',
);

const nextConfig = await importDefault('super-configs/eslint/next');
const nextTypeCheckedConfig = await importDefault('super-configs/eslint/next/type-checked');
const nextTypeCheckedEntry = nextTypeCheckedConfig.find(
  (entry) => entry.name === 'super-configs/next-ts-type-checked',
);
const nextEslint = new ESLint({ overrideConfigFile: true, overrideConfig: nextConfig });
const nextAppConfig = await nextEslint.calculateConfigForFile('app/page.tsx');

assert('@next/next' in nextAppConfig.plugins, 'Next.js preset must load the official plugin');
assert(
  nextAppConfig.rules['@next/next/no-html-link-for-pages'][0] === 2,
  'Next.js preset must enable Core Web Vitals rules',
);
assert(
  nextTypeCheckedEntry?.languageOptions?.parserOptions?.projectService === true,
  'type-checked Next.js preset must enable projectService',
);
assert(
  nextTypeCheckedEntry?.rules?.['@typescript-eslint/no-floating-promises'] === 'error',
  'type-checked Next.js preset must enable type-aware rules',
);

assert(
  reactFactoryConfig.at(-1)?.name === 'super-configs/vitest',
  'factory react option must keep companion presets last',
);
assert(
  eslintFactoryModule
    .createEslintConfig({ react: true, language: 'js' })
    .some((entry) => entry.name === 'super-configs/react-jsx'),
  'factory react option must use the React JSX preset for JavaScript',
);

for (const specifier of [
  'super-configs/eslint/browser/ts-type-checked',
  'super-configs/eslint/bun/ts-type-checked',
  'super-configs/eslint/node/ts-type-checked',
  'super-configs/eslint/react-native/tsx-type-checked',
  'super-configs/eslint/react/tsx-type-checked',
  'super-configs/eslint/ts-type-checked',
]) {
  const config = await importDefault(specifier);
  const usesProjectService = config.some(
    (entry) => entry.languageOptions?.parserOptions?.projectService === true,
  );
  const enablesTypedRule = config.some(
    (entry) => entry.rules?.['@typescript-eslint/no-floating-promises'] === 'error',
  );
  const scopesEveryConfigToTypeScript = config.every((entry) => entry.files?.includes('**/*.ts'));

  assert(usesProjectService, `${specifier} must enable projectService`);
  assert(enablesTypedRule, `${specifier} must enable type-aware rules`);
  assert(scopesEveryConfigToTypeScript, `${specifier} must only target TypeScript files`);
}

for (const [specifier, filePath] of [
  ['super-configs/eslint/browser/js', 'fixture.js'],
  ['super-configs/eslint/browser/ts', 'fixture.ts'],
  ['super-configs/eslint/browser/ts-type-checked', 'fixture.ts'],
  ['super-configs/eslint/bun/js', 'fixture.js'],
  ['super-configs/eslint/bun/ts', 'fixture.ts'],
  ['super-configs/eslint/bun/ts-type-checked', 'fixture.ts'],
  ['super-configs/eslint/js', 'fixture.js'],
  ['super-configs/eslint/node/js', 'fixture.js'],
  ['super-configs/eslint/node/ts', 'fixture.ts'],
  ['super-configs/eslint/node/ts-type-checked', 'fixture.ts'],
  ['super-configs/eslint/expo', 'fixture.tsx'],
  ['super-configs/eslint/expo/type-checked', 'src/index.ts'],
  ['super-configs/eslint/next', 'app/page.tsx'],
  ['super-configs/eslint/next/type-checked', 'src/index.ts'],
  ['super-configs/eslint/react/jsx', 'fixture.jsx'],
  ['super-configs/eslint/react-native/jsx', 'fixture.native.jsx'],
  ['super-configs/eslint/react-native/tsx', 'fixture.native.tsx'],
  ['super-configs/eslint/react-native/tsx-type-checked', 'src/eslint/index.ts'],
  ['super-configs/eslint/react/tsx', 'fixture.tsx'],
  ['super-configs/eslint/react/tsx-type-checked', 'src/index.ts'],
  ['super-configs/eslint/ts', 'fixture.ts'],
  ['super-configs/eslint/ts-type-checked', 'fixture.ts'],
]) {
  const config = await importDefault(specifier);
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: config,
  });
  const calculatedConfig = await eslint.calculateConfigForFile(filePath);

  for (const ruleName of ['no-unassigned-vars', 'no-useless-assignment', 'preserve-caught-error']) {
    assert(
      calculatedConfig.rules[ruleName][0] === 0,
      `${specifier} must preserve the ESLint 9 recommended behavior for ${ruleName}`,
    );
  }
}

for (const [specifier, filePath, code] of [
  ['super-configs/eslint/js', 'fixture.js', 'export const value = 1;\n'],
  ['super-configs/eslint/ts', 'fixture.ts', 'export const value: number = 1;\n'],
  [
    'super-configs/eslint/ts-type-checked',
    'src/eslint/index.ts',
    'export const value: number = 1;\n',
  ],
  [
    'super-configs/eslint/react/jsx',
    'fixture.jsx',
    'export const Component = () => <button type="button">OK</button>;\n',
  ],
  ['super-configs/eslint/expo', 'fixture.tsx', 'export const Screen = () => <View />;\n'],
  ['super-configs/eslint/expo/type-checked', 'src/index.ts', 'export const value: number = 1;\n'],
  ['super-configs/eslint/next', 'app/page.tsx', 'export const Page = () => <main>OK</main>;\n'],
  ['super-configs/eslint/next/type-checked', 'src/index.ts', 'export const value: number = 1;\n'],
  [
    'super-configs/eslint/react/tsx',
    'fixture.tsx',
    'export const Component = () => <button type="button">OK</button>;\n',
  ],
  [
    'super-configs/eslint/react/tsx-type-checked',
    'src/index.ts',
    'export const value: number = 1;\n',
  ],
  [
    'super-configs/eslint/react-native/jsx',
    'fixture.android.jsx',
    'export default function Screen() { return <View />; }\n',
  ],
  [
    'super-configs/eslint/react-native/tsx',
    'fixture.ios.tsx',
    'export default function Screen() { return <View />; }\n',
  ],
  [
    'super-configs/eslint/react-native/tsx-type-checked',
    'src/eslint/index.ts',
    'export const value: number = 1;\n',
  ],
  ['super-configs/eslint/jest', 'fixture.test.js', "it('works', () => {});\n"],
  ['super-configs/eslint/vitest', 'fixture.test.js', "it('works', () => {});\n"],
]) {
  const config = await importDefault(specifier);
  const reactVersionOverride =
    specifier.includes('/react/') || specifier.includes('/expo') || specifier.includes('/next')
      ? [
          {
            settings: { react: { version: '19.0' } },
            ...(specifier.includes('/next')
              ? { rules: { '@next/next/no-html-link-for-pages': 'off' } }
              : {}),
          },
        ]
      : [];
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [...config, ...reactVersionOverride],
  });
  const [result] = await eslint.lintText(code, { filePath });

  assert(result.fatalErrorCount === 0, `${specifier} must execute successfully on ESLint 10`);
}

for (const path of [
  'biome.json',
  'biome.react-native.json',
  'lib/tsconfig/base.json',
  'lib/tsconfig/browser.json',
  'lib/tsconfig/bun.json',
  'lib/tsconfig/expo.json',
  'lib/tsconfig/next.json',
  'lib/tsconfig/node.json',
  'lib/tsconfig/react.json',
  'lib/tsconfig/react-native.json',
  'lib/tsconfig/strict.json',
  'markdownlint.json',
  'typedoc.json',
]) {
  await readJson(path);
}

const biomeUrl = import.meta.resolve('super-configs/biome');
const biomeConfig = JSON.parse(await readFile(new URL(biomeUrl), 'utf8'));
const reactNativeBiomeUrl = import.meta.resolve('super-configs/biome/react-native');
const reactNativeBiomeConfig = JSON.parse(await readFile(new URL(reactNativeBiomeUrl), 'utf8'));

assert(
  biomeConfig.json?.formatter?.indentStyle === 'space' &&
    biomeConfig.json?.formatter?.indentWidth === 4,
  'super-configs/biome must format JSON with four-space indentation',
);

assert(
  reactNativeBiomeConfig.formatter?.indentStyle === 'space' &&
    reactNativeBiomeConfig.formatter?.indentWidth === 2 &&
    reactNativeBiomeConfig.javascript?.formatter?.quoteStyle === 'single' &&
    reactNativeBiomeConfig.json?.formatter?.indentStyle === 'space' &&
    reactNativeBiomeConfig.json?.formatter?.indentWidth === 4,
  'super-configs/biome/react-native must include the base formatter settings',
);

for (const [name, config] of [
  ['super-configs/biome', biomeConfig],
  ['super-configs/biome/react-native', reactNativeBiomeConfig],
]) {
  assert(
    config.markdown?.formatter?.enabled === false && config.yaml?.formatter?.enabled === false,
    `${name} must keep Markdown and YAML formatting disabled`,
  );
}

for (const [group, rule, level] of [
  ['suspicious', 'noReactNativeDeepImports', 'error'],
  ['style', 'noReactNativeLiteralColors', 'warn'],
  ['correctness', 'noReactNativeRawText', 'error'],
  ['correctness', 'useReactNativePlatformComponents', 'error'],
]) {
  assert(
    reactNativeBiomeConfig.linter?.rules?.[group]?.[rule] === level,
    `super-configs/biome/react-native must configure ${group}.${rule} as ${level}`,
  );
}

const biomeEntrypoint = join(root, 'node_modules/@biomejs/biome/bin/biome');
const biomeConsumerFixtureDirectory = await mkdtemp(join(tmpdir(), 'super-configs-biome-'));
const biomeConsumerConfigPath = join(biomeConsumerFixtureDirectory, 'biome.json');
const biomeConsumerJsonPath = join(biomeConsumerFixtureDirectory, 'input.json');
const biomeConsumerSourcePath = join(biomeConsumerFixtureDirectory, 'input.js');
const biomeFixturePath = join(root, '.react-native-biome-fixture.tsx');
const biomeFixture = `import InternalView from 'react-native/Libraries/Components/View/View';
import { ProgressBarAndroid, StyleSheet, View } from 'react-native';

const styles = StyleSheet.create({ root: { color: '#fff' } });

export const Screen = () => (
  <View style={styles.root}>
    Hello
    <ProgressBarAndroid />
    <InternalView />
  </View>
);
`;

let reactNativeLint;
let reactNativeFormat;
let reactNativeFormattedSource;

try {
  await mkdir(join(biomeConsumerFixtureDirectory, 'node_modules'));
  await symlink(root, join(biomeConsumerFixtureDirectory, 'node_modules/super-configs'), 'dir');
  await writeFile(
    biomeConsumerConfigPath,
    JSON.stringify({ extends: ['super-configs/biome/react-native'] }),
  );
  await writeFile(
    biomeConsumerSourcePath,
    'const greeting = "hello";\nfunction greet() {\nconsole.log(greeting);\n}\n',
  );
  await writeFile(biomeConsumerJsonPath, '{\n"nested": {\n"value": "hello"\n}\n}\n');
  reactNativeFormat = spawnSync(
    process.execPath,
    [
      biomeEntrypoint,
      'format',
      '--config-path',
      biomeConsumerConfigPath,
      biomeConsumerSourcePath,
      biomeConsumerJsonPath,
      '--write',
    ],
    { encoding: 'utf8' },
  );
  reactNativeFormattedSource = await readFile(biomeConsumerSourcePath, 'utf8');
  const reactNativeFormattedJson = await readFile(biomeConsumerJsonPath, 'utf8');

  assert(
    reactNativeFormattedJson === '{\n    "nested": {\n        "value": "hello"\n    }\n}\n',
    'super-configs/biome/react-native must format JSON with four-space indentation',
  );
  await writeFile(biomeFixturePath, biomeFixture);
  reactNativeLint = spawnSync(
    process.execPath,
    [
      biomeEntrypoint,
      'lint',
      '--config-path',
      join(root, 'biome.react-native.json'),
      biomeFixturePath,
      '--reporter=json',
    ],
    { encoding: 'utf8' },
  );
} finally {
  await rm(biomeConsumerFixtureDirectory, { force: true, recursive: true });
  await rm(biomeFixturePath, { force: true });
}

const reactNativeLintOutput = `${reactNativeLint.stdout}${reactNativeLint.stderr}`;

assert(reactNativeFormat.status === 0, 'React Native Biome fixture must format successfully');
assert(
  reactNativeFormattedSource ===
    "const greeting = 'hello';\nfunction greet() {\n  console.log(greeting);\n}\n",
  'super-configs/biome/react-native must inherit single quotes and two-space indentation',
);
assert(reactNativeLint.status === 1, 'React Native Biome fixture must produce diagnostics');

for (const rule of [
  'noReactNativeDeepImports',
  'noReactNativeLiteralColors',
  'noReactNativeRawText',
  'useReactNativePlatformComponents',
]) {
  assert(reactNativeLintOutput.includes(rule), `React Native Biome fixture must trigger ${rule}`);
}

for (const specifier of [
  'super-configs/tsconfig/base',
  'super-configs/tsconfig/browser',
  'super-configs/tsconfig/bun',
  'super-configs/tsconfig/expo',
  'super-configs/tsconfig/next',
  'super-configs/tsconfig/node',
  'super-configs/tsconfig/react',
  'super-configs/tsconfig/react-native',
  'super-configs/tsconfig/strict',
]) {
  const url = import.meta.resolve(specifier);
  const config = JSON.parse(await readFile(new URL(url), 'utf8'));

  assert(config.compilerOptions, `${specifier} must define compilerOptions`);
}

for (const [specifier, baseConfig] of [
  ['super-configs/tsconfig/expo', 'expo/tsconfig.base'],
  ['super-configs/tsconfig/react-native', '@react-native/typescript-config'],
]) {
  const url = import.meta.resolve(specifier);
  const config = JSON.parse(await readFile(new URL(url), 'utf8'));

  assert(config.extends === baseConfig, `${specifier} must extend ${baseConfig}`);
  assert(config.compilerOptions.strict === true, `${specifier} must enable strict mode`);
}

const nodeTsconfigUrl = import.meta.resolve('super-configs/tsconfig/node');
const nodeTsconfig = JSON.parse(await readFile(new URL(nodeTsconfigUrl), 'utf8'));
const nextTsconfigUrl = import.meta.resolve('super-configs/tsconfig/next');
const nextTsconfig = JSON.parse(await readFile(new URL(nextTsconfigUrl), 'utf8'));

assert(
  nodeTsconfig.compilerOptions.types?.includes('node'),
  'super-configs/tsconfig/node must explicitly include Node.js types',
);
assert(nextTsconfig.extends === './react.json', 'Next.js TSConfig must extend the React preset');
assert(
  nextTsconfig.compilerOptions.plugins?.some((plugin) => plugin.name === 'next'),
  'Next.js TSConfig must enable the Next.js TypeScript plugin',
);

const strictTsconfigFixtureDirectory = await mkdtemp(join(tmpdir(), 'super-configs-strict-'));

let strictTsconfigCheck;

try {
  await mkdir(join(strictTsconfigFixtureDirectory, 'node_modules/@types'), { recursive: true });
  await symlink(root, join(strictTsconfigFixtureDirectory, 'node_modules/super-configs'), 'dir');
  await symlink(
    join(root, 'node_modules/@types/node'),
    join(strictTsconfigFixtureDirectory, 'node_modules/@types/node'),
    'dir',
  );
  await writeFile(
    join(strictTsconfigFixtureDirectory, 'package.json'),
    JSON.stringify({ type: 'module' }),
  );
  await writeFile(
    join(strictTsconfigFixtureDirectory, 'tsconfig.json'),
    JSON.stringify({
      extends: ['super-configs/tsconfig/node', 'super-configs/tsconfig/strict'],
      compilerOptions: { noEmit: true },
      include: ['*.ts'],
    }),
  );
  await writeFile(
    join(strictTsconfigFixtureDirectory, 'shape.ts'),
    'export interface Shape {\n  sides: number;\n}\n',
  );
  await writeFile(
    join(strictTsconfigFixtureDirectory, 'valid.ts'),
    `import type { Shape } from './shape.js';

export type { Shape as ReexportedShape } from './shape.js';
export const first = (items: string[]): string | undefined => items[0];
export const sides = (shape: Shape): number => shape.sides;

class Base {
  run(): void {}
}

export class Child extends Base {
  override run(): void {}
}
`,
  );
  await writeFile(
    join(strictTsconfigFixtureDirectory, 'invalid.ts'),
    `import { Shape } from './shape.js';

export { Shape as ReexportedShape } from './shape.js';
export const first = (items: string[]): string => items[0];
export const sides = (shape: Shape): number => shape.sides;

class Base {
  run(): void {}
}

export class Child extends Base {
  run(): void {}
}
`,
  );
  strictTsconfigCheck = spawnSync(
    process.execPath,
    [join(root, 'node_modules/typescript/bin/tsc6'), '-p', strictTsconfigFixtureDirectory],
    { encoding: 'utf8' },
  );
} finally {
  await rm(strictTsconfigFixtureDirectory, { recursive: true, force: true });
}

const strictTsconfigOutput = `${strictTsconfigCheck.stdout}${strictTsconfigCheck.stderr}`;

assert(
  !/(^|\n)valid\.ts\(/.test(strictTsconfigOutput),
  `super-configs/tsconfig/strict must accept valid code:\n${strictTsconfigOutput}`,
);

for (const [option, code] of [
  ['verbatimModuleSyntax', 'TS1484'],
  ['isolatedModules', 'TS1205'],
  ['noUncheckedIndexedAccess', 'TS2322'],
  ['noImplicitOverride', 'TS4114'],
]) {
  assert(
    strictTsconfigOutput.includes(`error ${code}`),
    `super-configs/tsconfig/strict must enable ${option} (${code}):\n${strictTsconfigOutput}`,
  );
}

for (const [runtime, source, leakedGlobalError] of [
  [
    'browser',
    `import { double } from './math';

export const render = (): void => {
  document.body.textContent = String(double(2));
  window.addEventListener('resize', () => undefined);
};
export const leaked = process.env.NODE_ENV;
`,
    'TS2591',
  ],
  [
    'bun',
    `import { double } from './math.ts';

export const server = Bun.serve({
  port: 3000,
  fetch: () => new Response(String(double(2))),
});
export const file = Bun.file('package.json');
export const leaked = document.title;
`,
    'TS2584',
  ],
]) {
  const runtimeFixtureDirectory = await mkdtemp(join(tmpdir(), `super-configs-${runtime}-`));

  let runtimeCheck;

  try {
    await mkdir(join(runtimeFixtureDirectory, 'node_modules/@types'), { recursive: true });
    await symlink(root, join(runtimeFixtureDirectory, 'node_modules/super-configs'), 'dir');

    for (const typesPackage of ['@types/node', '@types/bun', 'bun-types']) {
      await symlink(
        join(root, 'node_modules', typesPackage),
        join(runtimeFixtureDirectory, 'node_modules', typesPackage),
        'dir',
      );
    }

    await writeFile(
      join(runtimeFixtureDirectory, 'package.json'),
      JSON.stringify({ type: 'module' }),
    );
    await writeFile(
      join(runtimeFixtureDirectory, 'tsconfig.json'),
      JSON.stringify({
        extends: [`super-configs/tsconfig/${runtime}`, 'super-configs/tsconfig/strict'],
        include: ['*.ts'],
      }),
    );
    await writeFile(
      join(runtimeFixtureDirectory, 'math.ts'),
      'export const double = (value: number): number => value * 2;\n',
    );
    await writeFile(join(runtimeFixtureDirectory, 'index.ts'), source);
    runtimeCheck = spawnSync(
      process.execPath,
      [join(root, 'node_modules/typescript/bin/tsc6'), '-p', runtimeFixtureDirectory],
      { encoding: 'utf8' },
    );
  } finally {
    await rm(runtimeFixtureDirectory, { recursive: true, force: true });
  }

  const runtimeOutput = `${runtimeCheck.stdout}${runtimeCheck.stderr}`;
  const runtimeErrors = runtimeOutput.match(/error TS\d+/g) ?? [];

  assert(
    JSON.stringify(runtimeErrors) === JSON.stringify([`error ${leakedGlobalError}`]),
    `super-configs/tsconfig/${runtime} must type its runtime APIs and reject foreign globals:\n${runtimeOutput}`,
  );
}

for (const specifier of ['super-configs/bunfig', 'super-configs/bunfig.toml']) {
  const url = import.meta.resolve(specifier);
  const bunfig = await readFile(new URL(url), 'utf8');

  assert(bunfig.includes('[test]'), `${specifier} must define the test section`);
  assert(bunfig.includes('coverage = true'), `${specifier} must enable coverage`);
  assert(bunfig.includes('coverageReporter = ["text", "lcov"]'), `${specifier} must emit LCOV`);
}

const typesConsumerFixtureDirectory = await mkdtemp(join(tmpdir(), 'super-configs-types-'));

let typesConsumerCheck;

try {
  await mkdir(join(typesConsumerFixtureDirectory, 'node_modules'));
  await symlink(root, join(typesConsumerFixtureDirectory, 'node_modules/super-configs'), 'dir');
  await symlink(
    join(root, 'node_modules/vitest'),
    join(typesConsumerFixtureDirectory, 'node_modules/vitest'),
    'dir',
  );
  await writeFile(
    join(typesConsumerFixtureDirectory, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        noEmit: true,
        strict: true,
        types: [],
      },
      files: ['index.ts'],
    }),
  );
  await writeFile(
    join(typesConsumerFixtureDirectory, 'index.ts'),
    `import commitlintConfig from 'super-configs/commitlint';
import jestConfig from 'super-configs/jest';
import jestExpoConfig from 'super-configs/jest/expo';
import jestReactNativeConfig from 'super-configs/jest/react-native';
import semanticReleaseConfig from 'super-configs/semantic-release';
import stylelintConfig from 'super-configs/stylelint';
import vitestConfig from 'super-configs/vitest';
import vitestReactConfig from 'super-configs/vitest/react';
import { mergeConfig } from 'vitest/config';

export const commitlint = { ...commitlintConfig, extends: [...commitlintConfig.extends] };
export const jest = { ...jestConfig, testMatch: ['**/*.test.ts'] };
export const presets: string[] = [jestExpoConfig.preset, jestReactNativeConfig.preset];
export const release = { ...semanticReleaseConfig, branches: ['main', 'next'] };
export const stylelint = { ...stylelintConfig, rules: { ...stylelintConfig.rules } };
export const vitest = mergeConfig(vitestConfig, { test: { include: ['src/**/*.test.ts'] } });
export const vitestReact = mergeConfig(vitestReactConfig, { test: { environment: 'happy-dom' } });
`,
  );
  typesConsumerCheck = spawnSync(
    process.execPath,
    [join(root, 'node_modules/typescript/bin/tsc6'), '-p', typesConsumerFixtureDirectory],
    { encoding: 'utf8' },
  );
} finally {
  await rm(typesConsumerFixtureDirectory, { recursive: true, force: true });
}

assert(
  typesConsumerCheck.status === 0,
  `root config exports must ship type declarations:\n${typesConsumerCheck.stdout}${typesConsumerCheck.stderr}`,
);

for (const [specifier, keys] of [
  ['super-configs/commitlint', ['extends']],
  ['super-configs/jest', ['testEnvironment', 'transform', 'moduleFileExtensions', 'verbose']],
  ['super-configs/jest/expo', ['preset', 'verbose']],
  ['super-configs/jest/react-native', ['preset', 'verbose']],
  ['super-configs/semantic-release', ['branches', 'plugins']],
  ['super-configs/stylelint', ['extends', 'rules']],
]) {
  const config = await importDefault(specifier);

  assert(
    JSON.stringify(Object.keys(config).sort()) === JSON.stringify([...keys].sort()),
    `${specifier} type declaration must list the same keys as the runtime config`,
  );
}

for (const path of [
  '.editorconfig',
  'commitlint.config.d.ts',
  'jest.config.d.ts',
  'jest.expo.config.d.ts',
  'jest.react-native.config.d.ts',
  'semantic-release.config.d.ts',
  'vitest.config.d.ts',
  'vitest.react.config.d.ts',
  'stylelint.config.d.ts',
  'commitlint.config.js',
  'jest.config.js',
  'lib/cli/index.js',
  'lib/test/bunfig.toml',
  'semantic-release.config.js',
  'vitest.config.js',
  'vitest.react.config.js',
  'stylelint.config.js',
]) {
  await access(join(root, path));
}

const { default: getSemanticReleaseConfig } = await import(
  '../node_modules/semantic-release/lib/get-config.js'
);
const semanticReleaseFixtureDirectory = await mkdtemp(join(tmpdir(), 'super-configs-release-'));
const semanticReleaseContext = {
  env: {},
  logger: { error() {}, log() {}, success() {}, warn() {} },
  stderr: process.stderr,
  stdout: process.stdout,
};

let semanticReleaseConsumerConfig;
let semanticReleaseRepositoryConfig;

try {
  await mkdir(join(semanticReleaseFixtureDirectory, 'node_modules'));
  await symlink(root, join(semanticReleaseFixtureDirectory, 'node_modules/super-configs'), 'dir');
  await writeFile(
    join(semanticReleaseFixtureDirectory, 'package.json'),
    JSON.stringify({
      name: 'fixture',
      version: '1.0.0',
      repository: 'https://github.com/example/fixture.git',
    }),
  );
  await writeFile(
    join(semanticReleaseFixtureDirectory, '.releaserc.json'),
    JSON.stringify({ extends: 'super-configs/semantic-release' }),
  );
  semanticReleaseConsumerConfig = await getSemanticReleaseConfig(
    { ...semanticReleaseContext, cwd: semanticReleaseFixtureDirectory },
    {},
  );
  semanticReleaseRepositoryConfig = await getSemanticReleaseConfig(
    { ...semanticReleaseContext, cwd: root },
    {},
  );
} finally {
  await rm(semanticReleaseFixtureDirectory, { recursive: true, force: true });
}

for (const [source, { options, plugins }] of [
  ['consumer extends', semanticReleaseConsumerConfig],
  ['repository .releaserc.json', semanticReleaseRepositoryConfig],
]) {
  const pluginNames = options.plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin));

  assert(
    JSON.stringify(options.branches) === JSON.stringify(['main']),
    `${source} must release from main`,
  );
  assert(
    JSON.stringify(pluginNames) ===
      JSON.stringify([
        '@semantic-release/commit-analyzer',
        '@semantic-release/release-notes-generator',
        '@semantic-release/changelog',
        '@semantic-release/npm',
        '@semantic-release/git',
        '@semantic-release/github',
      ]),
    `${source} must load the shared semantic-release plugins in order`,
  );
  assert(
    typeof plugins.analyzeCommits === 'function' && typeof plugins.prepare === 'function',
    `${source} must resolve every semantic-release plugin`,
  );
}

const vitestReactFixtureDirectory = await mkdtemp(join(tmpdir(), 'super-configs-vitest-react-'));
const vitestReactRuns = [];

try {
  await mkdir(join(vitestReactFixtureDirectory, 'src'));
  await mkdir(join(vitestReactFixtureDirectory, 'node_modules/@testing-library'), {
    recursive: true,
  });
  await symlink(root, join(vitestReactFixtureDirectory, 'node_modules/super-configs'), 'dir');

  for (const dependency of [
    'vitest',
    'react',
    'react-dom',
    'jsdom',
    'happy-dom',
    '@testing-library/react',
    '@testing-library/dom',
  ]) {
    await symlink(
      join(root, 'node_modules', dependency),
      join(vitestReactFixtureDirectory, 'node_modules', dependency),
      'dir',
    );
  }

  await writeFile(
    join(vitestReactFixtureDirectory, 'package.json'),
    JSON.stringify({ type: 'module' }),
  );
  await writeFile(
    join(vitestReactFixtureDirectory, 'src/Counter.tsx'),
    `import { useState } from 'react';

export const Counter = () => {
  const [count, setCount] = useState(0);

  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      Count: {count}
    </button>
  );
};
`,
  );
  await writeFile(
    join(vitestReactFixtureDirectory, 'src/Counter.test.tsx'),
    `import { fireEvent, render, screen } from '@testing-library/react';
import { Counter } from './Counter';

it('renders and updates in the DOM', () => {
  render(<Counter />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button').textContent).toBe('Count: 1');
  expect(window.navigator.userAgent).toContain(process.env.EXPECTED_DOM);
});

it('cleans up the document between tests', () => {
  expect(document.body.innerHTML).toBe('');
});
`,
  );
  await writeFile(
    join(vitestReactFixtureDirectory, 'vitest.jsdom.config.js'),
    "export { default } from 'super-configs/vitest/react';\n",
  );
  await writeFile(
    join(vitestReactFixtureDirectory, 'vitest.happy-dom.config.js'),
    `import vitestReactConfig from 'super-configs/vitest/react';
import { mergeConfig } from 'vitest/config';

export default mergeConfig(vitestReactConfig, { test: { environment: 'happy-dom' } });
`,
  );

  for (const [configFile, expectedDom] of [
    ['vitest.jsdom.config.js', 'jsdom'],
    ['vitest.happy-dom.config.js', 'HappyDOM'],
  ]) {
    vitestReactRuns.push([
      configFile,
      spawnSync(
        process.execPath,
        [join(root, 'node_modules/vitest/vitest.mjs'), 'run', '--config', configFile],
        {
          cwd: vitestReactFixtureDirectory,
          encoding: 'utf8',
          env: { ...process.env, EXPECTED_DOM: expectedDom, NO_COLOR: '1' },
        },
      ),
    ]);
  }
} finally {
  await rm(vitestReactFixtureDirectory, { recursive: true, force: true });
}

for (const [configFile, run] of vitestReactRuns) {
  assert(
    run.status === 0 && run.stdout.includes('Tests  2 passed (2)'),
    `super-configs/vitest/react must run React Testing Library tests with ${configFile}:\n${run.stdout}${run.stderr}`,
  );
}

const bunfig = await readText('lib/test/bunfig.toml');

assert(bunfig.includes('coverageDir = "coverage"'), 'bunfig must use the coverage directory');

const readme = await readText('README.md');

for (const documentedValue of [
  '--react-native',
  '--expo',
  '--next',
  'super-configs/biome/react-native',
  'super-configs/eslint/expo',
  'super-configs/eslint/expo/type-checked',
  'super-configs/eslint/next',
  'super-configs/eslint/next/type-checked',
  'super-configs/eslint/react-native/jsx',
  'super-configs/eslint/react-native/tsx',
  'super-configs/eslint/react-native/tsx-type-checked',
  'super-configs/eslint/react/tsx-type-checked',
  'super-configs/jest/expo',
  'super-configs/jest/react-native',
  'super-configs/tsconfig/browser',
  'super-configs/tsconfig/bun',
  'super-configs/tsconfig/expo',
  'super-configs/tsconfig/next',
  'super-configs/tsconfig/react-native',
  'super-configs/tsconfig/strict',
  'super-configs/vitest/react',
]) {
  assert(readme.includes(documentedValue), `README must document ${documentedValue}`);
}

console.log('exports ok');
