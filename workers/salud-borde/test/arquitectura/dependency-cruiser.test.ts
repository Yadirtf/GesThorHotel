import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';

const AQUI = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(AQUI, 'fixtures');
const CLI = resolve(AQUI, '../../node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
const CONFIGURACION = resolve(AQUI, '../../../compartido/dependency-cruiser.cjs');

interface Violacion {
  readonly regla: string;
  readonly desde: string;
}

/** Cada `viola-<regla>.ts` (o `viola-<regla>-a.ts`) debe romper justo esa regla. */
function casosEsperados(): Violacion[] {
  const archivos = (carpeta: string): string[] =>
    readdirSync(carpeta, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? archivos(join(carpeta, e.name)) : [join(carpeta, e.name)],
    );
  return archivos(join(FIXTURES, 'src'))
    .map((ruta) => relative(FIXTURES, ruta))
    .flatMap((desde) => {
      const regla = /viola-(.+?)(-a)?\.ts$/.exec(desde)?.[1];
      return regla && !desde.endsWith('-b.ts') ? [{ regla, desde }] : [];
    });
}

describe('Reglas de capas de los Workers (dependency-cruiser)', () => {
  let violaciones: Violacion[];
  let reglas: string[];

  beforeAll(async () => {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [CLI, 'src', '--config', CONFIGURACION, '--output-type', 'json'],
      { cwd: FIXTURES, maxBuffer: 16 * 1024 * 1024 },
    );
    const { summary } = JSON.parse(stdout) as {
      summary: {
        violations: { from: string; rule: { name: string } }[];
        ruleSetUsed: { forbidden: { name: string }[] };
      };
    };
    violaciones = summary.violations.map((v) => ({ regla: v.rule.name, desde: v.from }));
    reglas = summary.ruleSetUsed.forbidden.map((r) => r.name);
  }, 60_000);

  it.each(casosEsperados())('la regla $regla falla ante $desde', (caso) => {
    expect(violaciones).toContainEqual(caso);
  });

  it('toda regla configurada tiene un fixture que la rompe', () => {
    const cubiertas = new Set(casosEsperados().map((c) => c.regla));
    expect(reglas.filter((r) => !cubiertas.has(r))).toEqual([]);
  });

  it('cada violación viene de un fixture que la espera (sin falsos positivos)', () => {
    const casos = casosEsperados();
    const sobrantes = violaciones.filter(
      (v) => !casos.some((c) => c.desde === v.desde && c.regla === v.regla),
    );
    expect(sobrantes).toEqual([]);
  });
});
