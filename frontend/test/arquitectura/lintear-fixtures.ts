import { resolve } from 'node:path';
import { ESLint } from 'eslint';

/** Raíz del frontend y de los fixtures que imitan su src/. */
const RAIZ_FRONTEND = resolve(import.meta.dirname, '../..');
const RAIZ_FIXTURES = resolve(import.meta.dirname, 'fixtures');

export interface MensajeLint {
  readonly archivo: string;
  readonly regla: string | null;
  readonly mensaje: string;
}

/**
 * Corre ESLint con la configuración real del frontend sobre los fixtures. Con `cwd` en los
 * fixtures, los patrones `src/**` de la configuración los ven igual que al código de producción.
 */
export async function lintearFixtures(): Promise<readonly MensajeLint[]> {
  const eslint = new ESLint({
    cwd: RAIZ_FIXTURES,
    overrideConfigFile: resolve(RAIZ_FRONTEND, 'eslint.config.js'),
    // El lint normal ignora los fixtures; aquí se revisan a propósito.
    ignore: false,
  });
  const resultados = await eslint.lintFiles(['src/**/*.{ts,tsx}']);
  return resultados.flatMap((resultado) =>
    resultado.messages.map((m) => ({
      archivo: resultado.filePath.slice(RAIZ_FIXTURES.length + 1),
      regla: m.ruleId,
      mensaje: m.message,
    })),
  );
}

/** Un caso: la regla debe fallar exactamente una vez en el archivo con un mensaje reconocible. */
export interface CasoRegla {
  readonly regla: string;
  readonly archivo: string;
  readonly mensaje: RegExp;
}

export const coincidencias = (mensajes: readonly MensajeLint[], caso: CasoRegla) =>
  mensajes.filter(
    (m) => m.regla === caso.regla && m.archivo === caso.archivo && caso.mensaje.test(m.mensaje),
  );
