/** Una lista de 500 habitaciones pesa unos 20 KB: de aquí para arriba no es una. */
export const MAXIMO_ARCHIVO = 2 * 1024 * 1024;
/**
 * Descomprimido, sumando las partes que se abren. Una parte comprimida no escribe más de lo que el
 * zip dijo; una guardada tal cual pesa lo que ocupa, diga lo que diga: por eso se cuenta lo mayor.
 */
export const MAXIMO_ABIERTO = 8 * 1024 * 1024;
/** Más que cualquier número, piso o tipo válido; lo que sobra no se guarda ni se muestra. */
export const MAXIMO_CELDA = 250;
