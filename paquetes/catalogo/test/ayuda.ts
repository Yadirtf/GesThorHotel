import { Dinero, porcentajeDePuntos } from '@gesthor/dominio';
import { type Catalogo, type DefinicionCatalogo, catalogoOFallar } from '../src/catalogo.js';
import { type Modulo } from '../src/index.js';

export const nucleo: Modulo = {
  codigo: 'nucleo',
  nombre: 'Núcleo',
  descripcion: 'Base',
  tipo: 'nucleo',
  estado: 'disponible',
  epica: 9,
  dependencias: [],
  precio: {
    forma: 'por-habitacion',
    porHabitacion: Dinero.dePesos(6_000n),
    minimoPorSede: Dinero.dePesos(99_000n),
  },
};

export const opcional = (
  codigo: string,
  pesos: bigint,
  dependencias: readonly string[] = [],
  estado: Modulo['estado'] = 'disponible',
): Modulo => ({
  codigo,
  nombre: `Módulo ${codigo}`,
  descripcion: 'Prueba',
  tipo: 'opcional',
  estado,
  epica: 21,
  dependencias,
  precio: { forma: 'fijo', porSede: Dinero.dePesos(pesos) },
});

/** servicios ← lavanderia; servicios ← pos ← bar (cadena de dos niveles); spa sin dependencias. */
export const MODULOS_PRUEBA: readonly Modulo[] = [
  nucleo,
  opcional('servicios', 29_000n),
  opcional('lavanderia', 19_000n, ['servicios']),
  opcional('pos', 59_000n, ['servicios']),
  opcional('bar', 10_000n, ['pos']),
  opcional('spa', 25_000n),
  opcional('futuro', 50_000n, [], 'proximamente'),
];

export const definicion = (cambios: Partial<DefinicionCatalogo> = {}): DefinicionCatalogo => ({
  version: '2026-12-14',
  provisional: true,
  ivaConfirmado: false,
  tasaIva: porcentajeDePuntos(19n),
  diasMaximosPrueba: 30,
  modulos: MODULOS_PRUEBA,
  ...cambios,
});

export const catalogoPrueba = (cambios: Partial<DefinicionCatalogo> = {}): Catalogo =>
  catalogoOFallar(definicion(cambios));

export const pesos = (monto: Dinero): string => monto.aTexto();
