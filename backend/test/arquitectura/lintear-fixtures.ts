import { resolve } from 'node:path';
import { ESLint } from 'eslint';
import { RAIZ_BACKEND, RAIZ_FIXTURES } from './raices';

/** Severidad de ESLint para un error (1 es aviso). */
export const SEVERIDAD_ERROR = 2;

export interface MensajeLint {
  readonly archivo: string;
  readonly regla: string | null;
  readonly severidad: number;
  readonly mensaje: string;
}

export interface CasoLint {
  readonly regla: string;
  readonly archivo: string;
  readonly mensaje: RegExp;
}

/**
 * Corre ESLint con la configuración real del backend. Con `overrideConfigFile`, ESLint resuelve los
 * patrones `files` contra `cwd`: así los fixtures se ven como si fueran src/. Si una versión futura
 * cambia eso, los casos dejan de coincidir y las pruebas fallan (no pasan en silencio).
 */
export async function lintearFixtures(): Promise<readonly MensajeLint[]> {
  const eslint = new ESLint({
    cwd: RAIZ_FIXTURES,
    overrideConfigFile: resolve(RAIZ_BACKEND, 'eslint.config.mjs'),
    // El lint normal ignora los fixtures; aquí se revisan a propósito.
    ignore: false,
    // Ningún fixture puede silenciarse con comentarios eslint-disable.
    allowInlineConfig: false,
  });
  const resultados = await eslint.lintFiles(['src/**/*.ts']);
  return resultados.flatMap((resultado) =>
    resultado.messages.map((m) => ({
      archivo: resultado.filePath.slice(RAIZ_FIXTURES.length + 1),
      regla: m.ruleId,
      severidad: m.severity,
      mensaje: m.message,
    })),
  );
}

/** Mensajes que cumplen el caso como error (un aviso no cuenta: la regla quedó debilitada). */
export const coincidencias = (mensajes: readonly MensajeLint[], caso: CasoLint) =>
  mensajes.filter(
    (m) =>
      m.regla === caso.regla &&
      m.archivo === caso.archivo &&
      m.severidad === SEVERIDAD_ERROR &&
      caso.mensaje.test(m.mensaje),
  );
