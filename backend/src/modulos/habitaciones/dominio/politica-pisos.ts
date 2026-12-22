import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorInventario, errorInventario } from './errores-inventario';
import { type Inventario, MAXIMO_PISOS, type Piso } from './inventario';
import { leerNombre, mismoNombre } from './nombres';

export const leerNombrePiso = (texto: string): string | null => leerNombre(texto, 1, 40);

const nombreLibre = (texto: string, otros: readonly Piso[]): Resultado<string, ErrorInventario> => {
  const nombre = leerNombrePiso(texto);
  if (nombre === null) return fallo(errorInventario('piso.nombre_invalido'));
  return otros.some((p) => mismoNombre(p.nombre, nombre))
    ? fallo(errorInventario('piso.nombre_repetido'))
    : exito(nombre);
};

export function validarPisoNuevo(
  nuevo: Piso,
  pisos: readonly Piso[],
): Resultado<Piso, ErrorInventario> {
  const nombre = nombreLibre(nuevo.nombre, pisos);
  if (!nombre.ok) return nombre;
  if (pisos.length >= MAXIMO_PISOS) return fallo(errorInventario('piso.tope_alcanzado'));
  return exito({ pisoId: nuevo.pisoId, nombre: nombre.valor });
}

export const validarNombrePiso = (
  piso: Piso,
  nombre: string,
  pisos: readonly Piso[],
): Resultado<string, ErrorInventario> =>
  nombreLibre(
    nombre,
    pisos.filter((p) => p.pisoId !== piso.pisoId),
  );

/** Cuentan también las inactivas: conservan su piso para cuando vuelvan. */
export const validarEliminarPiso = (
  pisoId: string,
  { habitaciones }: Inventario,
): ErrorInventario | null =>
  habitaciones.some((h) => h.pisoId === pisoId) ? errorInventario('piso.con_habitaciones') : null;
