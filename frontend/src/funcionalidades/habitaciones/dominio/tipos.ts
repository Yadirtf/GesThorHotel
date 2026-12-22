import { exito, fallo, type Resultado } from '@gesthor/dominio';

import {
  AMENIDADES,
  type Camas,
  CLASES_CAMA,
  type ClaseCama,
  type DatosTipo,
  MAXIMO_CAMAS,
  MAXIMO_CAPACIDAD,
  type TipoHabitacion,
} from './inventario';

const PERSONAS: Readonly<Record<ClaseCama, number>> = {
  sencilla: 1,
  semidoble: 1,
  doble: 2,
  queen: 2,
  king: 2,
  camarote: 2,
  'sofa-cama': 1,
};

const cuantas = (camas: Camas, clase: ClaseCama): number => camas[clase] ?? 0;

export const totalCamas = (camas: Camas): number =>
  CLASES_CAMA.reduce((suma, clase) => suma + cuantas(camas, clase), 0);

/** Cuántas personas duermen con esas camas: lo que se propone; el hotel puede corregirlo. */
export const personasEn = (camas: Camas): number =>
  Math.min(
    MAXIMO_CAPACIDAD,
    CLASES_CAMA.reduce((suma, clase) => suma + cuantas(camas, clase) * PERSONAS[clase], 0),
  );

/** Las camas con una clase en otra cantidad; en cero, la clase desaparece. */
export const conCamas = (camas: Camas, clase: ClaseCama, cantidad: number): Camas =>
  Object.fromEntries(
    CLASES_CAMA.map((c) => [c, c === clase ? cantidad : cuantas(camas, c)] as const).filter(
      ([, n]) => n > 0,
    ),
  );

/** Para no empezar en blanco: las habitaciones más comunes. Todo se puede cambiar después. */
export const PUNTOS_DE_PARTIDA: readonly { readonly nombre: string; readonly camas: Camas }[] = [
  { nombre: 'Sencilla', camas: { sencilla: 1 } },
  { nombre: 'Matrimonial', camas: { doble: 1 } },
  { nombre: 'Dos camas', camas: { sencilla: 2 } },
  { nombre: 'Familiar', camas: { sencilla: 2, doble: 1 } },
];

export type ErroresTipo = Partial<Readonly<Record<keyof DatosTipo, string>>>;

/** Los mismos límites que la API: el error aparece al guardar, sin ir a la red. */
export function validarTipo(datos: DatosTipo): Resultado<DatosTipo, ErroresTipo> {
  const nombre = datos.nombre.trim().replace(/\s+/g, ' ');
  const largo = Array.from(nombre).length;
  const camas = totalCamas(datos.camas);
  const errores: ErroresTipo = {
    ...(largo < 2 || largo > 60 ? { nombre: 'Escribe el nombre, entre 2 y 60 caracteres.' } : {}),
    ...(camas < 1 ? { camas: 'Agrega al menos una cama.' } : {}),
    ...(camas > MAXIMO_CAMAS ? { camas: `Son demasiadas camas: máximo ${MAXIMO_CAMAS}.` } : {}),
    // Sin camas la capacidad da cero: basta con pedir las camas.
    ...(camas > 0 && datos.capacidad < 1 ? { capacidad: 'Debe caber al menos una persona.' } : {}),
  };
  return Object.keys(errores).length > 0 ? fallo(errores) : exito({ ...datos, nombre });
}

/** Lo que cambió frente al tipo guardado: el PATCH lleva solo eso. */
export function cambiosDeTipo(tipo: TipoHabitacion, datos: DatosTipo): Partial<DatosTipo> {
  const camas = CLASES_CAMA.some((c) => cuantas(tipo.camas, c) !== cuantas(datos.camas, c));
  const amenidades = AMENIDADES.some(
    (a) => tipo.amenidades.includes(a) !== datos.amenidades.includes(a),
  );
  return {
    ...(tipo.nombre === datos.nombre ? {} : { nombre: datos.nombre }),
    ...(tipo.capacidad === datos.capacidad ? {} : { capacidad: datos.capacidad }),
    ...(camas ? { camas: datos.camas } : {}),
    ...(amenidades ? { amenidades: datos.amenidades } : {}),
  };
}
