import { type Resultado, exito, fallo, lugarDeMunicipio } from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';
import {
  type CambiosSede,
  type DatosSede,
  type ErrorSede,
  errorSede,
  FORMATO_RNT,
  MAXIMO_SEDES,
  type Sede,
} from './sede';

/** En NFC: «Café» escrito con la tilde aparte no es otro nombre que se ve igual. */
const leerNombre = (texto: string): string | null =>
  leerTextoVisible(texto, { minimo: 2, maximo: 120 })?.normalize('NFC') ?? null;

/** Solo códigos de la lista DIVIPOLA: el DANE los publica y la DIAN los pide así. */
const municipioValido = (codigo: string): boolean => lugarDeMunicipio(codigo) !== undefined;

/**
 * Mayúsculas y espacios no distinguen dos sedes («Centro» y « centro »). El índice único de la base
 * (lower) respalda esta regla; si en algún alfabeto pliegan distinto, el repositorio traduce su choque al mismo
 * error.
 */
const claveNombre = (nombre: string): string => nombre.toLocaleLowerCase('es-CO');

/** Una sede nueva válida y sin chocar con las que ya tiene el hotel (activas o no). */
export function validarNuevaSede(
  datos: {
    readonly nombre: string;
    readonly municipioCodigo: string;
    readonly rnt?: string | null;
  },
  existentes: readonly Sede[],
): Resultado<DatosSede, ErrorSede> {
  const nombre = leerNombre(datos.nombre);
  if (nombre === null) return fallo(errorSede('sede.nombre_invalido'));
  if (!municipioValido(datos.municipioCodigo)) return fallo(errorSede('sede.municipio_invalido'));
  const rnt = datos.rnt ?? null;
  if (rnt !== null && !FORMATO_RNT.test(rnt)) return fallo(errorSede('sede.rnt_invalido'));
  if (existentes.length >= MAXIMO_SEDES) return fallo(errorSede('sede.tope_alcanzado'));
  const choque = conflicto({ nombre, rnt }, existentes);
  if (choque) return fallo(choque);
  return exito({ nombre, municipioCodigo: datos.municipioCodigo, rnt });
}

/** Cambios válidos de una sede; devuelve solo lo que de verdad cambia (vacío si nada). */
export function validarCambiosSede(
  sede: Sede,
  cambios: CambiosSede,
  existentes: readonly Sede[],
): Resultado<CambiosSede, ErrorSede> {
  const final: { nombre?: string; municipioCodigo?: string; rnt?: string | null } = {};
  if (cambios.nombre !== undefined) {
    const nombre = leerNombre(cambios.nombre);
    if (nombre === null) return fallo(errorSede('sede.nombre_invalido'));
    if (nombre !== sede.nombre) final.nombre = nombre;
  }
  if (cambios.municipioCodigo !== undefined) {
    if (!municipioValido(cambios.municipioCodigo))
      return fallo(errorSede('sede.municipio_invalido'));
    if (cambios.municipioCodigo !== sede.municipioCodigo)
      final.municipioCodigo = cambios.municipioCodigo;
  }
  if (cambios.rnt !== undefined) {
    if (cambios.rnt !== null && !FORMATO_RNT.test(cambios.rnt)) {
      return fallo(errorSede('sede.rnt_invalido'));
    }
    if (cambios.rnt !== sede.rnt) final.rnt = cambios.rnt;
  }
  const otras = existentes.filter((s) => s.sedeId !== sede.sedeId);
  const choque = conflicto({ nombre: final.nombre ?? null, rnt: final.rnt ?? null }, otras);
  return choque ? fallo(choque) : exito(final);
}

/** Desactivar nunca deja al hotel sin una sede activa: sin ella nadie podría entrar a trabajar. */
export function validarDesactivar(sede: Sede, existentes: readonly Sede[]): ErrorSede | null {
  if (sede.estado === 'inactiva') return null;
  const activas = existentes.filter((s) => s.estado === 'activa').length;
  return activas <= 1 ? errorSede('sede.ultima_activa') : null;
}

/** Misma sede creada dos veces con el mismo id (reintento): igual si los datos coinciden. */
export const mismaSede = (sede: Sede, datos: DatosSede): boolean =>
  sede.nombre === datos.nombre &&
  sede.municipioCodigo === datos.municipioCodigo &&
  sede.rnt === datos.rnt;

function conflicto(
  nuevo: { readonly nombre: string | null; readonly rnt: string | null },
  otras: readonly Sede[],
): ErrorSede | null {
  if (nuevo.nombre !== null) {
    const clave = claveNombre(nuevo.nombre);
    if (otras.some((s) => claveNombre(s.nombre) === clave))
      return errorSede('sede.nombre_repetido');
  }
  if (nuevo.rnt !== null && otras.some((s) => s.rnt === nuevo.rnt)) {
    return errorSede('sede.rnt_repetido');
  }
  return null;
}
