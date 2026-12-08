import { resolve } from 'node:path';
import { ESLint } from 'eslint';

/** Raíz del frontend y de los fixtures que imitan su src/. */
const RAIZ_FRONTEND = resolve(import.meta.dirname, '../..');
const RAIZ_FIXTURES = resolve(import.meta.dirname, 'fixtures');

export interface MensajeLint {
  readonly archivo: string;
  readonly regla: string | null;
  readonly severidad: number;
  readonly mensaje: string;
}

/**
 * Corre ESLint con la configuración real del frontend sobre los fixtures. Con `overrideConfigFile`,
 * ESLint resuelve los patrones `files` contra `cwd`: así `src/**` ve los fixtures como código de
 * producción. Si una versión futura cambia eso, los casos dejan de coincidir y las pruebas fallan.
 */
export async function lintearFixtures(): Promise<readonly MensajeLint[]> {
  const eslint = new ESLint({
    cwd: RAIZ_FIXTURES,
    overrideConfigFile: resolve(RAIZ_FRONTEND, 'eslint.config.js'),
    // El lint normal ignora los fixtures; aquí se revisan a propósito.
    ignore: false,
    // Ningún fixture puede silenciarse con comentarios eslint-disable.
    allowInlineConfig: false,
  });
  const resultados = await eslint.lintFiles(['src/**/*.{ts,tsx}']);
  return resultados.flatMap((resultado) =>
    resultado.messages.map((m) => ({
      archivo: resultado.filePath.slice(RAIZ_FIXTURES.length + 1),
      regla: m.ruleId,
      severidad: m.severity,
      mensaje: m.message,
    })),
  );
}

/** Severidad de ESLint para un error (1 es aviso). */
const SEVERIDAD_ERROR = 2;

/** Un caso: la regla debe fallar como error en el archivo con un mensaje reconocible. */
export interface CasoRegla {
  readonly regla: string;
  readonly archivo: string;
  readonly mensaje: RegExp;
}

export const coincidencias = (mensajes: readonly MensajeLint[], caso: CasoRegla) =>
  mensajes.filter(
    (m) =>
      m.regla === caso.regla &&
      m.archivo === caso.archivo &&
      m.severidad === SEVERIDAD_ERROR &&
      caso.mensaje.test(m.mensaje),
  );
