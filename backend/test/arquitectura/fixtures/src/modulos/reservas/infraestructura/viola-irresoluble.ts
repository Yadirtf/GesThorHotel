// sin-imports-irresolubles: el archivo importado no existe.
// @ts-expect-error El archivo no existe a propósito.
import { nada } from './no-existe';

export const vacio = nada as unknown;
