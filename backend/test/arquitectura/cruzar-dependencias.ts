import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { RAIZ_BACKEND, RAIZ_FIXTURES } from './raices';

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
const CLI = resolve(RAIZ_BACKEND, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
const CONFIGURACION = resolve(RAIZ_BACKEND, '.dependency-cruiser.cjs');

/**
 * Corre dependency-cruiser con la configuración real del backend sobre los fixtures, igual que
 * `pnpm lint:capas` lo hace sobre src/. Sin shell: argumentos fijos con execFile.
 */
export async function cruzarDependencias(): Promise<ResultadoCruce> {
  const { stdout } = await ejecutar(
    process.execPath,
    [CLI, 'src', '--config', CONFIGURACION, '--output-type', 'json'],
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
