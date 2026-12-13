import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  copyNewFile,
  createBiomeConfig,
  createEslintConfig,
  createJestConfig,
  createTsconfig,
  type InitOptions,
  main,
  mergePackageScripts,
  parseArgs,
  pathExists,
  runInit,
  writeNewFile,
} from '../src/cli/index.js';

const defaultOptions: InitOptions = {
  expo: false,
  runtime: 'node',
  language: 'ts',
  typeChecked: false,
  force: false,
  jest: false,
  next: false,
  react: false,
  reactNative: false,
  scripts: false,
  vitest: false,
};

describe('CLI argument parsing', () => {
  it('returns defaults when no arguments are provided', () => {
    expect(parseArgs([])).toEqual({ command: undefined, options: defaultOptions, help: false });
  });

  it('parses the command and every independent flag', () => {
    expect(
      parseArgs([
        'init',
        '--runtime',
        'bun',
        '--language',
        'ts',
        '--force',
        '--jest',
        '--react',
        '--scripts',
        '-h',
      ]),
    ).toEqual({
      command: 'init',
      options: {
        ...defaultOptions,
        runtime: 'bun',
        force: true,
        jest: true,
        react: true,
        scripts: true,
      },
      help: true,
    });

    expect(parseArgs(['init', '--runtime', 'browser', '--language', 'js', '--vitest'])).toEqual({
      command: 'init',
      options: {
        ...defaultOptions,
        runtime: 'browser',
        language: 'js',
        vitest: true,
      },
      help: false,
    });
    expect(parseArgs(['--help']).help).toBe(true);
    expect(parseArgs(['init', '--type-checked']).options.typeChecked).toBe(true);
    expect(parseArgs(['init', '--react', '--type-checked']).options).toMatchObject({
      react: true,
      typeChecked: true,
    });
    expect(parseArgs(['init', '--react-native']).options.reactNative).toBe(true);
    expect(parseArgs(['init', '--expo']).options.expo).toBe(true);
    expect(parseArgs(['init', '--next']).options.next).toBe(true);
  });

  it.each([
    [['init', '--runtime', 'deno'], '--runtime must be one of: node, browser, bun'],
    [['init', '--language', 'coffee'], '--language must be one of: js, ts'],
    [['init', '--unknown'], 'Unknown option: --unknown'],
    [['init', '--language', 'js', '--type-checked'], '--type-checked requires --language ts'],
    [['init', '--jest', '--vitest'], 'choose either --jest or --vitest, not both'],
    [['init', '--language', 'js', '--react'], '--react requires --language ts'],
    [
      ['init', '--react', '--react-native'],
      'choose one of --next, --react, --react-native, or --expo',
    ],
    [
      ['init', '--react-native', '--expo'],
      'choose one of --next, --react, --react-native, or --expo',
    ],
    [['init', '--next', '--react'], 'choose one of --next, --react, --react-native, or --expo'],
  ])('rejects invalid arguments: %s', (args, message) => {
    expect(() => parseArgs(args)).toThrowError(message);
  });
});

describe('CLI templates', () => {
  it.each([
    [{ ...defaultOptions, vitest: true }, "testFramework: 'vitest'"],
    [{ ...defaultOptions, jest: true }, "testFramework: 'jest'"],
    [defaultOptions, 'createEslintConfig'],
    [{ ...defaultOptions, react: true, vitest: true }, "testFramework: 'vitest'"],
    [{ ...defaultOptions, react: true, jest: true }, "testFramework: 'jest'"],
    [{ ...defaultOptions, react: true }, 'react: true'],
    [{ ...defaultOptions, react: true, typeChecked: true }, 'typeChecked: true'],
    [{ ...defaultOptions, reactNative: true }, 'reactNative: true'],
    [{ ...defaultOptions, reactNative: true, typeChecked: true }, 'typeChecked: true'],
    [{ ...defaultOptions, expo: true }, 'expo: true'],
    [{ ...defaultOptions, next: true }, 'next: true'],
  ] as const)('creates the expected ESLint template', (options, expectedOption) => {
    expect(createEslintConfig(options)).toContain(expectedOption);
  });

  it('emits a single factory call without companion imports', () => {
    const config = createEslintConfig({ ...defaultOptions, vitest: true });

    expect(config).toBe(`import { createEslintConfig } from 'super-configs/eslint';

export default createEslintConfig({
  runtime: 'node',
  language: 'ts',
  typeChecked: false,
  testFramework: 'vitest',
  ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
});
`);
  });

  it('omits runtime and typeChecked from the React template', () => {
    const config = createEslintConfig({ ...defaultOptions, react: true, vitest: true });

    expect(config).toContain('react: true');
    expect(config).toContain('storybook-static/**');
    expect(config).not.toContain('runtime:');
    expect(config).not.toContain('typeChecked:');
  });

  it('omits runtime and preserves typeChecked in the React template when enabled', () => {
    const config = createEslintConfig({
      ...defaultOptions,
      react: true,
      typeChecked: true,
    });

    expect(config).toContain('react: true');
    expect(config).toContain('typeChecked: true');
    expect(config).not.toContain('runtime:');
  });

  it('omits runtime and preserves typeChecked in the React Native template', () => {
    const config = createEslintConfig({
      ...defaultOptions,
      reactNative: true,
      typeChecked: true,
    });

    expect(config).toContain('reactNative: true');
    expect(config).toContain('typeChecked: true');
    expect(config).not.toContain('runtime:');
  });

  it('uses the dedicated Expo ESLint preset and preserves typeChecked', () => {
    const config = createEslintConfig({
      ...defaultOptions,
      expo: true,
      typeChecked: true,
    });

    expect(config).toContain('expo: true');
    expect(config).toContain('typeChecked: true');
    expect(config).not.toContain('reactNative: true');
    expect(config).not.toContain('runtime:');
  });

  it('uses the dedicated Next.js ESLint preset and preserves typeChecked', () => {
    const config = createEslintConfig({
      ...defaultOptions,
      next: true,
      typeChecked: true,
    });

    expect(config).toContain('next: true');
    expect(config).toContain('typeChecked: true');
    expect(config).toContain("ignores: ['.next/**', 'out/**'");
    expect(config).not.toContain('runtime:');
  });

  it('omits testFramework when no test flag is passed', () => {
    expect(createEslintConfig(defaultOptions)).not.toContain('testFramework');
  });

  it('includes the selected runtime and language in the generic ESLint template', () => {
    const config = createEslintConfig({
      ...defaultOptions,
      runtime: 'browser',
      language: 'js',
    });

    expect(config).toContain("runtime: 'browser'");
    expect(config).toContain("language: 'js'");
  });

  it.each([
    [{ ...defaultOptions, next: true }, 'next', '.next/dev/types/**/*.ts'],
    [{ ...defaultOptions, react: true }, 'react', 'src/**/*.tsx'],
    [{ ...defaultOptions, reactNative: true }, 'react-native', undefined],
    [{ ...defaultOptions, expo: true }, 'expo', '.expo/types/**/*.ts'],
    [{ ...defaultOptions, runtime: 'browser', react: true }, 'react', 'src/**/*.tsx'],
    [{ ...defaultOptions, runtime: 'browser' }, 'browser', undefined],
    [{ ...defaultOptions, runtime: 'bun' }, 'bun', undefined],
    [defaultOptions, 'node', undefined],
  ] as const)('creates the expected TSConfig template', (options, preset, extraInclude) => {
    const config = createTsconfig(options);

    expect(config).toContain(`super-configs/tsconfig/${preset}`);

    if (extraInclude === undefined) {
      expect(config).not.toContain('src/**/*.tsx');
    } else {
      expect(config).toContain(extraInclude);
    }
  });

  it('creates the base Biome template', () => {
    expect(JSON.parse(createBiomeConfig(defaultOptions))).toEqual({
      $schema: 'https://biomejs.dev/schemas/2.6.11/schema.json',
      extends: ['super-configs/biome'],
    });
  });

  it('creates the React Native Biome template', () => {
    expect(JSON.parse(createBiomeConfig({ ...defaultOptions, reactNative: true }))).toEqual({
      $schema: 'https://biomejs.dev/schemas/2.6.11/schema.json',
      extends: ['super-configs/biome/react-native'],
    });
  });

  it('uses the React Native Biome preset for Expo', () => {
    expect(JSON.parse(createBiomeConfig({ ...defaultOptions, expo: true }))).toEqual({
      $schema: 'https://biomejs.dev/schemas/2.6.11/schema.json',
      extends: ['super-configs/biome/react-native'],
    });
  });

  it.each([
    [defaultOptions, 'super-configs/jest'],
    [{ ...defaultOptions, reactNative: true }, 'super-configs/jest/react-native'],
    [{ ...defaultOptions, expo: true }, 'super-configs/jest/expo'],
  ] as const)('creates the expected Jest template', (options, preset) => {
    expect(createJestConfig(options)).toBe(`export { default } from '${preset}';\n`);
  });
});

describe('CLI file operations', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'super-configs-test-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('detects paths and writes new files without overwriting by default', async () => {
    const target = join(directory, 'config.txt');

    expect(await pathExists(target)).toBe(false);
    expect(await writeNewFile(target, 'first', false)).toBe(true);
    expect(await pathExists(target)).toBe(true);
    expect(await writeNewFile(target, 'second', false)).toBe(false);
    expect(await readFile(target, 'utf8')).toBe('first');
    expect(await writeNewFile(target, 'forced', true)).toBe(true);
    expect(await readFile(target, 'utf8')).toBe('forced');
  });

  it('copies new files and supports forced replacement', async () => {
    const source = join(directory, 'source.txt');
    const target = join(directory, 'target.txt');

    await writeFile(source, 'source');

    expect(await copyNewFile(source, target, false)).toBe(true);
    await writeFile(source, 'updated');
    expect(await copyNewFile(source, target, false)).toBe(false);
    expect(await copyNewFile(source, target, true)).toBe(true);
    expect(await readFile(target, 'utf8')).toBe('updated');
  });

  it('creates package scripts and preserves existing commands', async () => {
    const target = join(directory, 'package.json');

    expect(await mergePackageScripts(target, false)).toBe(true);
    const created = JSON.parse(await readFile(target, 'utf8'));

    expect(created.scripts.check).toBe('npm run lint && npm run format:check');

    created.scripts.lint = 'custom-lint';
    await writeFile(target, JSON.stringify(created));
    expect(await mergePackageScripts(target, false)).toBe(false);
    expect(await mergePackageScripts(target, true)).toBe(true);
    const forced = JSON.parse(await readFile(target, 'utf8'));

    expect(forced.scripts.lint).toBe('eslint .');
  });

  it('adds scripts when package.json has no scripts property', async () => {
    const target = join(directory, 'package.json');

    await writeFile(target, '{"name":"fixture"}');

    expect(await mergePackageScripts(target, false)).toBe(true);
    expect(JSON.parse(await readFile(target, 'utf8')).scripts.lint).toBe('eslint .');
  });

  it('initializes TypeScript files and reports skipped files on a second run', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const originalDirectory = process.cwd();

    try {
      process.chdir(directory);
      await runInit(defaultOptions);
    } finally {
      process.chdir(originalDirectory);
    }

    expect(await pathExists(join(directory, 'eslint.config.js'))).toBe(true);
    expect(await pathExists(join(directory, 'biome.json'))).toBe(true);
    expect(await pathExists(join(directory, 'tsconfig.json'))).toBe(true);
    expect(await pathExists(join(directory, 'jest.config.js'))).toBe(false);
    expect(log).toHaveBeenCalledWith('created tsconfig.json');

    log.mockClear();
    await runInit(defaultOptions, { cwd: directory });
    expect(log).toHaveBeenCalledWith('skipped eslint.config.js (exists; use --force to overwrite)');
  });

  it('initializes the selected Jest config', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await runInit({ ...defaultOptions, expo: true, jest: true }, { cwd: directory });

    expect(await readFile(join(directory, 'jest.config.js'), 'utf8')).toBe(
      "export { default } from 'super-configs/jest/expo';\n",
    );
  });

  it('initializes Bun JavaScript projects with test config and package scripts', async () => {
    const packageRoot = join(directory, 'package-root');
    const project = join(directory, 'project');

    await mkdir(join(packageRoot, 'lib/test'), { recursive: true });
    await mkdir(project);
    await writeFile(join(packageRoot, 'lib/test/bunfig.toml'), '[test]\ncoverage = true\n');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await runInit(
      { ...defaultOptions, runtime: 'bun', language: 'js', scripts: true },
      { cwd: project, root: packageRoot },
    );

    expect(await pathExists(join(project, 'tsconfig.json'))).toBe(false);
    expect(await readFile(join(project, 'bunfig.toml'), 'utf8')).toContain('coverage = true');
    expect(
      JSON.parse(await readFile(join(project, 'package.json'), 'utf8')).scripts,
    ).toHaveProperty('check');

    await runInit(
      { ...defaultOptions, runtime: 'bun', language: 'js', scripts: true },
      { cwd: project, root: packageRoot },
    );
  });

  it('handles help, unknown commands, and init through the main entry point', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await main([], { cwd: directory });
    await main(['--help'], { cwd: directory });
    expect(log).toHaveBeenCalledTimes(2);
    await expect(main(['unknown'], { cwd: directory })).rejects.toThrowError(
      'Unknown command: unknown',
    );
    await main(['init', '--language', 'js'], { cwd: directory });
    expect(await pathExists(join(directory, 'eslint.config.js'))).toBe(true);
  });
});
