/** Con lo que se cobra en Wompi. Solo las de prueba: el cobro real se abre con #82 y el IVA confirmado (ADR-0011). */
export interface LlavesPasarela {
  readonly publica: string;
  readonly privada: string;
  readonly integridad: string;
}

const FORMAS: Readonly<Record<keyof LlavesPasarela, RegExp>> = {
  publica: /^pub_test_[\w-]{8,100}$/,
  privada: /^prv_test_[\w-]{8,100}$/,
  integridad: /^test_integrity_[\w-]{8,100}$/,
};

/** Las llaves, o cuáles faltan o no son de prueba. Nunca devuelve ni nombra un valor. */
export function leerLlaves(
  escritas: LlavesPasarela,
): { readonly llaves: LlavesPasarela } | { readonly malas: readonly (keyof LlavesPasarela)[] } {
  const malas = (Object.keys(FORMAS) as (keyof LlavesPasarela)[]).filter(
    (cual) => !FORMAS[cual].test(escritas[cual]),
  );
  return malas.length === 0 ? { llaves: escritas } : { malas };
}
