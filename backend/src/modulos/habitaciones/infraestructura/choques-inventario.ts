import type { CodigoErrorInventario } from '../dominio/errores-inventario';

/** La base rechazó algo que el dominio dejó pasar: revierte la transacción y vuelve como error del inventario. */
export class ChoqueInventario extends Error {
  constructor(readonly codigo: CodigoErrorInventario) {
    super(codigo);
  }
}

const UNICO = '23505';
const LLAVE_FORANEA = '23503';

/** Restricción que puede chocar en una escritura → su error. La misma llave dice cosas distintas al borrar. */
export type Choques = Readonly<Record<string, CodigoErrorInventario>>;

/** `porHistoria`: error de cualquier llave foránea que no esté en la lista (otra tabla apunta a la fila). */
export async function traducirChoques<T>(
  escritura: Promise<T>,
  choques: Choques,
  porHistoria?: CodigoErrorInventario,
): Promise<T> {
  try {
    return await escritura;
  } catch (causa) {
    const { code, constraint } =
      (causa as { cause?: { code?: unknown; constraint?: unknown } }).cause ?? {};
    if (code === UNICO || code === LLAVE_FORANEA) {
      const conocido =
        (typeof constraint === 'string' ? choques[constraint] : undefined) ??
        (code === LLAVE_FORANEA ? porHistoria : undefined);
      if (conocido) throw new ChoqueInventario(conocido);
    }
    throw causa;
  }
}
