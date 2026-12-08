import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { ESLint } from 'eslint';

/** Raíz del paquete backend y de los fixtures que imitan su src/. */
export const RAIZ_BACKEND = resolve(__dirname, '../..');
export const RAIZ_FIXTURES = resolve(__dirname, 'fixtures');

export interface Violacion {
  readonly regla: string;
  readonly severidad: string;
  readonly desde: string;
}

export interface ResultadoCruce {
  readonly violaciones: readonly Violacion[];
  readonly reglasConfiguradas: readonly string[];
}

interface SalidaJson {
  summary: {
    violations: { from: string; rule: { name: string; severity: string } }[];
    ruleSetUsed: { forbidden?: { name: string }[] };
  };
}

const ejecutar = promisify(execFile);
const CLI_DEPCRUISE = resolve(
  RAIZ_BACKEND,
  'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs',
);

/**
 * Corre dependency-cruiser con la configuración real del backend sobre los fixtures,
 * igual que `pnpm lint:capas` lo hace sobre src/.
 */
export async function cruzarDependencias(): Promise<ResultadoCruce> {
  const { stdout } = await ejecutar(
    process.execPath,
    [
      CLI_DEPCRUISE,
      'src',
      '--config',
      resolve(RAIZ_BACKEND, '.dependency-cruiser.cjs'),
      '--output-type',
      'json',
    ],
    { cwd: RAIZ_FIXTURES, maxBuffer: 16 * 1024 * 1024 },
  );
  const { summary } = JSON.parse(stdout) as SalidaJson;
  return {
    violaciones: summary.violations.map((v) => ({
      regla: v.rule.name,
      severidad: v.rule.severity,
      desde: v.from,
    })),
    reglasConfiguradas: (summary.ruleSetUsed.forbidden ?? []).map((regla) => regla.name),
  };
}

export interface MensajeLint {
  readonly archivo: string;
  readonly regla: string | null;
  readonly mensaje: string;
}

/** Corre ESLint con la configuración real del backend; los fixtures se ven como si fueran src/. */
export async function lintearFixtures(): Promise<readonly MensajeLint[]> {
  const eslint = new ESLint({
    cwd: RAIZ_FIXTURES,
    overrideConfigFile: resolve(RAIZ_BACKEND, 'eslint.config.mjs'),
    // El lint normal ignora los fixtures; aquí se revisan a propósito.
    ignore: false,
  });
  const resultados = await eslint.lintFiles(['src/**/*.ts']);
  return resultados.flatMap((resultado) =>
    resultado.messages.map((m) => ({
      archivo: resultado.filePath.slice(RAIZ_FIXTURES.length + 1),
      regla: m.ruleId,
      mensaje: m.message,
    })),
  );
}
