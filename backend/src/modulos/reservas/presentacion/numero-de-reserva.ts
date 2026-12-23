const NUMERO = /^[1-9]\d{0,9}$/;
const MAXIMO = 2_147_483_647;

/** null si no puede ser el número de una reserva. */
export function leerNumeroDeReserva(texto: string): number | null {
  if (!NUMERO.test(texto) || Number(texto) > MAXIMO) return null;
  return Number(texto);
}
