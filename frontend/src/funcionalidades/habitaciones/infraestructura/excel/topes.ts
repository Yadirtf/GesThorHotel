/** Una lista de 500 habitaciones pesa unos 20 KB: de aquí para arriba no es una. */
export const MAXIMO_ARCHIVO = 2 * 1024 * 1024;
/** Descomprimido, sumando las partes que se abren. Lo dice el zip, y `fflate` no escribe más de lo que dijo. */
export const MAXIMO_ABIERTO = 8 * 1024 * 1024;
