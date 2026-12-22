/** La base rechazó algo que el dominio dejó pasar: revierte la transacción y vuelve como error del módulo. */
export class ChoqueDeBase<C extends string> extends Error {
  constructor(readonly codigo: C) {
    super(codigo);
  }
}

const UNICO = '23505';
const LLAVE_FORANEA = '23503';
const EXCLUSION = '23P01';
const CHOQUES: readonly unknown[] = [UNICO, LLAVE_FORANEA, EXCLUSION];

/** Restricción que puede chocar en una escritura → su error. La misma llave dice cosas distintas al borrar. */
export type Choques<C extends string> = Readonly<Record<string, C>>;

/** `porHistoria`: error de cualquier llave foránea que no esté en la lista (otra tabla apunta a la fila). */
export async function traducirChoques<T, C extends string>(
  escritura: Promise<T>,
  choques: Choques<C>,
  porHistoria?: C,
): Promise<T> {
  try {
    return await escritura;
  } catch (causa) {
    const { code, constraint } =
      (causa as { cause?: { code?: unknown; constraint?: unknown } }).cause ?? {};
    if (CHOQUES.includes(code)) {
      const conocido =
        (typeof constraint === 'string' ? choques[constraint] : undefined) ??
        (code === LLAVE_FORANEA ? porHistoria : undefined);
      if (conocido) throw new ChoqueDeBase(conocido);
    }
    throw causa;
  }
}
