/** Los de uso diario. El de $ 1.000 va con las monedas: hay de las dos formas. */
export const BILLETES = ['100000', '50000', '20000', '10000', '5000', '2000'] as const;
export type Billete = (typeof BILLETES)[number];

export interface BilletesContados {
  /** Cuántos de cada uno, en cifras. */
  readonly cuantos: Readonly<Partial<Record<Billete, string>>>;
  /** Cuánto suman las monedas y los billetes de $ 1.000. */
  readonly monedas: string;
}
export const SIN_BILLETES: BilletesContados = { cuantos: {}, monedas: '' };

const MAXIMO_CIFRAS = 4;
export const cuantosDe = (texto: string): string =>
  texto.replace(/\D/g, '').slice(0, MAXIMO_CIFRAS);

/** Lo que suman, en cifras; vacío si no se ha contado nada. */
export function sumaDe({ cuantos, monedas }: BilletesContados): string {
  const contados = BILLETES.filter((billete) => cuantos[billete]);
  if (contados.length === 0 && monedas === '') return '';
  return contados
    .reduce(
      (suma, billete) => suma + BigInt(billete) * BigInt(cuantos[billete] ?? '0'),
      BigInt(monedas || '0'),
    )
    .toString();
}
