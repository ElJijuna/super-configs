#!/usr/bin/env node
import { access, copyFile, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Runtime = 'node' | 'browser' | 'bun';
type Language = 'js' | 'ts';

export interface InitOptions {
  expo: boolean;
  runtime: Runtime;
  language: Language;
  typeChecked: boolean;
  force: boolean;
  jest: boolean;
  next: boolean;
  react: boolean;
  reactNative: boolean;
  scripts: boolean;
  vitest: boolean;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const helpText = `Usage:
  super-configs init [options]

Options:
  --runtime <node|browser|bun>  Runtime globals to configure. Default: node
  --language <js|ts>            Project language. Default: ts
  --type-checked                Enable type-aware TypeScript ESLint
  --next                        Add Next.js ESLint and TSConfig setup
  --react                       Add React ESLint and TSConfig setup
  --react-native                Add React Native ESLint and TSConfig setup
  --expo                        Add Expo ESLint, Biome, and TSConfig setup
  --vitest                      Add Vitest ESLint setup
  --jest                        Add Jest config and ESLint setup
  --scripts                     Add package.json check scripts
  --force                       Overwrite existing config files
  -h, --help                    Show help
`;

export const parseArgs = (
  args: string[],
): { command?: string; options: InitOptions; help: boolean } => {
  const options: InitOptions = {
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

  let command: string | undefined;
  let help = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (!command && !arg.startsWith('-')) {
      command = arg;
      continue;
    }

    if (arg === '-h' || arg === '--help') {
      help = true;
      continue;
    }

    if (arg === '--type-checked') {
      options.typeChecked = true;
      continue;
    }

    if (arg === '--force') {
      options.force = true;
      continue;
    }

    if (arg === '--expo') {
      options.expo = true;
      continue;
    }

    if (arg === '--jest') {
      options.jest = true;
      continue;
    }

    if (arg === '--next') {
      options.next = true;
      continue;
    }

    if (arg === '--react') {
      options.react = true;
      continue;
    }

    if (arg === '--react-native') {
      options.reactNative = true;
      continue;
    }

    if (arg === '--scripts') {
      options.scripts = true;
      continue;
    }

    if (arg === '--vitest') {
      options.vitest = true;
      continue;
    }

    if (arg === '--runtime') {
      const runtime = args[index + 1];

      if (runtime !== 'node' && runtime !== 'browser' && runtime !== 'bun') {
        throw new Error('--runtime must be one of: node, browser, bun');
      }

      options.runtime = runtime;
      index += 1;
      continue;
    }

    if (arg === '--language') {
      const language = args[index + 1];

      if (language !== 'js' && language !== 'ts') {
        throw new Error('--language must be one of: js, ts');
      }

      options.language = language;
      index += 1;
      continue;
    }

    throw new Error(`Unknown option: ${arg}`);
  }

  if (options.language === 'js' && options.typeChecked) {
    throw new Error('--type-checked requires --language ts');
  }

  if (options.jest && options.vitest) {
    throw new Error('choose either --jest or --vitest, not both');
  }

  if (options.react && options.language === 'js') {
    throw new Error('--react requires --language ts');
  }

  if ([options.next, options.react, options.reactNative, options.expo].filter(Boolean).length > 1) {
    throw new Error('choose one of --next, --react, --react-native, or --expo');
  }

  return { command, options, help };
};

export const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);

    return true;
  } catch {
    return false;
  }
};

export const writeNewFile = async (
  path: string,
  contents: string,
  force: boolean,
): Promise<boolean> => {
  if (!force && (await pathExists(path))) {
    return false;
  }

  await writeFile(path, contents);

  return true;
};

export const copyNewFile = async (
  source: string,
  target: string,
  force: boolean,
): Promise<boolean> => {
  if (!force && (await pathExists(target))) {
    return false;
  }

  await copyFile(source, target);

  return true;
};

export const mergePackageScripts = async (target: string, force: boolean): Promise<boolean> => {
  const defaultScripts = {
    lint: 'eslint .',
    'lint:fix': 'eslint . --fix',
    format: 'biome check --write .',
    'format:check': 'biome check .',
    check: 'npm run lint && npm run format:check',
  };
  const packageJson = (await pathExists(target))
    ? JSON.parse(await readFile(target, 'utf8'))
    : { scripts: {} };
  const scripts = packageJson.scripts ?? {};

  let changed = false;

  for (const [name, command] of Object.entries(defaultScripts)) {
    if (force || scripts[name] === undefined) {
      scripts[name] = command;
      changed = true;
    }
  }

  if (!changed) {
    return false;
  }

  packageJson.scripts = scripts;
  await writeFile(target, `${JSON.stringify(packageJson, null, 2)}\n`);

  return true;
};

export const createEslintConfig = (options: InitOptions): string => {
  const testFramework = options.vitest ? 'vitest' : options.jest ? 'jest' : undefined;
  const ignores = options.next
    ? "['.next/**', 'out/**', 'coverage/**', 'node_modules/**']"
    : options.react
      ? "['dist/**', 'coverage/**', 'storybook-static/**', 'node_modules/**']"
      : "['dist/**', 'coverage/**', 'node_modules/**']";
  // Framework presets bring their own globals, so the factory ignores `runtime`.
  const factoryOptions = [
    ...(options.react
      ? ['react: true']
      : options.next
        ? ['next: true']
        : options.expo
          ? ['expo: true']
          : options.reactNative
            ? ['reactNative: true']
            : [`runtime: '${options.runtime}'`]),
    `language: '${options.language}'`,
    ...(options.react && !options.typeChecked ? [] : [`typeChecked: ${options.typeChecked}`]),
    ...(testFramework === undefined ? [] : [`testFramework: '${testFramework}'`]),
    `ignores: ${ignores}`,
  ];
  const factoryBody = factoryOptions.map((option) => `  ${option},`).join('\n');

  return `import { createEslintConfig } from 'super-configs/eslint';

export default createEslintConfig({
${factoryBody}
});
`;
};

export const createTsconfig = (options: InitOptions): string => {
  if (options.next) {
    return `{
  "extends": "super-configs/tsconfig/next",
  "include": ["next-env.d.ts", ".next/types/**/*.ts", ".next/dev/types/**/*.ts", "**/*.mts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
`;
  }

  if (options.expo) {
    return `{
  "extends": "super-configs/tsconfig/expo",
  "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.ts", "expo-env.d.ts"]
}
`;
  }

  if (options.reactNative) {
    return `{
  "extends": "super-configs/tsconfig/react-native"
}
`;
  }

  const preset = options.react ? 'react' : options.runtime;

  if (preset === 'bun') {
    return `{
  "extends": "super-configs/tsconfig/bun",
  "include": ["src/**/*.ts"]
}
`;
  }

  return `{
  "extends": "super-configs/tsconfig/${preset}",
  "compilerOptions": {
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src/**/*.ts"${preset === 'react' ? ', "src/**/*.tsx"' : ''}]
}
`;
};

export const createBiomeConfig = (options: Pick<InitOptions, 'expo' | 'reactNative'>): string => `{
  "$schema": "https://biomejs.dev/schemas/2.6.11/schema.json",
  "extends": ["super-configs/biome${options.reactNative || options.expo ? '/react-native' : ''}"]
}
`;

export const createJestConfig = (options: Pick<InitOptions, 'expo' | 'reactNative'>): string => {
  const preset = options.expo ? 'jest/expo' : options.reactNative ? 'jest/react-native' : 'jest';

  return `export { default } from 'super-configs/${preset}';
`;
};

interface RunInitContext {
  cwd?: string;
  root?: string;
}

export const runInit = async (
  options: InitOptions,
  context: RunInitContext = {},
): Promise<void> => {
  const workingDirectory = context.cwd ?? process.cwd();
  const packageRoot = context.root ?? root;
  const changed: string[] = [];
  const skipped: string[] = [];
  const write = async (target: string, contents: string) => {
    const written = await writeNewFile(resolve(workingDirectory, target), contents, options.force);

    (written ? changed : skipped).push(target);
  };
  const copy = async (source: string, target: string) => {
    const copied = await copyNewFile(
      resolve(packageRoot, source),
      resolve(workingDirectory, target),
      options.force,
    );

    (copied ? changed : skipped).push(target);
  };

  await write('eslint.config.js', createEslintConfig(options));
  await write('biome.json', createBiomeConfig(options));

  if (options.jest) {
    await write('jest.config.js', createJestConfig(options));
  }

  if (options.language === 'ts') {
    await write('tsconfig.json', createTsconfig(options));
  }

  if (options.runtime === 'bun') {
    await copy('lib/test/bunfig.toml', 'bunfig.toml');
  }

  if (options.scripts) {
    const written = await mergePackageScripts(
      resolve(workingDirectory, 'package.json'),
      options.force,
    );

    (written ? changed : skipped).push('package.json');
  }

  for (const file of changed) {
    console.log(`created ${file}`);
  }

  for (const file of skipped) {
    console.log(`skipped ${file} (exists; use --force to overwrite)`);
  }
};

export const main = async (
  args: string[] = process.argv.slice(2),
  context: RunInitContext = {},
): Promise<void> => {
  const { command, options, help } = parseArgs(args);

  if (help || !command) {
    console.log(helpText);

    return;
  }

  if (command !== 'init') {
    throw new Error(`Unknown command: ${command}`);
  }

  await runInit(options, context);
};

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    await main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    console.error(`${basename(process.argv[1] ?? 'super-configs')}: ${message}`);
    process.exitCode = 1;
  }
}
