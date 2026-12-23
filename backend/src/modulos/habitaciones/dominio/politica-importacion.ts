import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { CodigoFallo, Fallo } from './errores-importacion';
import type { FilaImportada } from './importacion';
import {
  type Habitacion,
  type Inventario,
  MAXIMO_HABITACIONES,
  MAXIMO_PISOS,
  type Piso,
} from './inventario';
import { clave } from './nombres';
import { leerNumeroHabitacion } from './numero-habitacion';
import { leerNombrePiso } from './politica-pisos';

export interface PorCrear {
  readonly pisos: readonly Piso[];
  readonly habitaciones: readonly Habitacion[];
}

/** PostgreSQL no guarda el carácter nulo ni medio par sustituto: ni siquiera en una fila que se va a omitir. */
const NO_SE_GUARDA = /[\0\p{Cs}]/u;

const falloGeneral = (codigo: CodigoFallo): Fallo => ({
  fila: null,
  campo: null,
  codigo,
  valor: null,
});

/**
 * Lo que falta crear de un archivo, o todo lo que hay por corregir a la vez. Un número que ya existe no es un
 * error: se deja como está, para poder subir otra vez la misma lista. Se aplica al pedir la carga y al procesarla,
 * porque el inventario pudo cambiar entre las dos.
 */
export function prepararImportacion(
  filas: readonly FilaImportada[],
  actual: Inventario,
  nuevoId: () => string,
): Resultado<PorCrear, readonly Fallo[]> {
  const existentes = new Set(actual.habitaciones.map((h) => h.numero));
  const tipos = new Map(actual.tipos.map((t) => [clave(t.nombre), t.tipoId]));
  const pisos = new Map(actual.pisos.map((p) => [clave(p.nombre), p.pisoId]));
  const vistos = new Set<string>();
  const pisosNuevos: Piso[] = [];
  const habitaciones: Habitacion[] = [];
  const fallos: Fallo[] = [];

  const pisoDe = (texto: string): string | null => {
    const nombre = leerNombrePiso(texto);
    if (nombre === null) return null;
    const conocido = pisos.get(clave(nombre));
    if (conocido) return conocido;
    const nuevo = { pisoId: nuevoId(), nombre };
    pisos.set(clave(nombre), nuevo.pisoId);
    pisosNuevos.push(nuevo);
    return nuevo.pisoId;
  };

  filas.forEach((escrita, fila) => {
    const marcar = (campo: NonNullable<Fallo['campo']>, codigo: CodigoFallo) => {
      fallos.push({ fila, campo, codigo, valor: escrita[campo] });
    };
    const numero = leerNumeroHabitacion(escrita.numero);
    if (numero === null) marcar('numero', 'habitacion.numero_invalido');
    else if (vistos.has(numero)) marcar('numero', 'importacion.numero_duplicado');
    else vistos.add(numero);
    const seGuarda = !NO_SE_GUARDA.test(`${escrita.tipo}\n${escrita.piso ?? ''}`);
    if (numero !== null && existentes.has(numero) && seGuarda) return;

    const tipoId = tipos.get(clave(escrita.tipo));
    if (!tipoId) marcar('tipo', 'importacion.tipo_desconocido');
    const pisoId = escrita.piso === null ? null : pisoDe(escrita.piso);
    if (escrita.piso !== null && pisoId === null) marcar('piso', 'piso.nombre_invalido');
    if (numero === null || !tipoId) return;
    habitaciones.push({ habitacionId: nuevoId(), numero, tipoId, pisoId, estado: 'activa' });
  });

  if (fallos.length > 0) return fallo(fallos);
  if (actual.habitaciones.length + habitaciones.length > MAXIMO_HABITACIONES) {
    return fallo([falloGeneral('habitacion.tope_alcanzado')]);
  }
  if (actual.pisos.length + pisosNuevos.length > MAXIMO_PISOS) {
    return fallo([falloGeneral('piso.tope_alcanzado')]);
  }
  return exito({ pisos: pisosNuevos, habitaciones });
}
