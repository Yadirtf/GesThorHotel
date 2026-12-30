import { createMemoryHistory } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';

import { crearEnrutador } from '../enrutador/enrutador';
import { PERMISOS_DE } from '../menu/apoyo-permisos';
import { armarMenu } from '../menu/armar-menu';
import { entradasRegistradas } from '../menu/entradas-registradas';
import { esDeLaConsola, seAbreASoporte } from './pantallas-abiertas';

/** Sirven para cambiar algo, muestran datos que soporte no ve, o no son del hotel. Al agregar una pantalla, decide. */
const CERRADAS = [
  '/actividad',
  '/arma-tu-plan',
  '/caja/$turnoId/cerrar',
  '/cuenta',
  '/empresas/',
  '/empresas/$companiaId/',
  '/empresas/$companiaId/convenio',
  '/empresas/$companiaId/cuenta',
  '/empresas/nueva',
  '/entrar',
  '/equipo/',
  '/equipo/$miembroId',
  '/equipo/dispositivos',
  '/equipo/invitar',
  '/habitaciones/agregar',
  '/habitaciones/importar',
  '/habitaciones/tipos/$tipoId',
  '/habitaciones/tipos/nuevo',
  '/huespedes/',
  '/huespedes/$huespedId/',
  '/huespedes/$huespedId/corregir',
  '/huespedes/autorizacion',
  '/huespedes/nuevo',
  '/invitacion',
  '/mi-plan',
  '/pagar/$ordenId',
  '/registro',
  '/reservas/$reservaId/check-in',
  '/reservas/$reservaId/habitacion',
  '/reservas/grupos/$grupoId/agregar',
  '/reservas/grupos/$grupoId/apartar',
  '/reservas/grupos/$grupoId/confirmar/$bloqueoId',
  '/reservas/grupos/apartar',
  '/reservas/grupos/nuevo',
  '/reservas/nueva',
  '/reservas/recibir',
  '/sedes/$sedeId',
  '/sedes/nueva',
  '/tarifas/planes/$planId',
  '/tarifas/planes/nuevo',
  '/tarifas/precios',
  '/tarifas/temporadas/$temporadaId',
  '/tarifas/temporadas/nueva',
];

const rutas = Object.keys(
  crearEnrutador(createMemoryHistory({ initialEntries: ['/'] })).routesById,
).filter((id) => id !== '__root__' && !esDeLaConsola(id));

describe('pantallas que se abren dando soporte (#118)', () => {
  it('cada pantalla de la app está abierta o cerrada a propósito', () => {
    expect(rutas.filter((id) => !seAbreASoporte(id)).toSorted()).toEqual(CERRADAS.toSorted());
    expect(rutas.filter((id) => seAbreASoporte(id))).toHaveLength(18);
  });

  it('la lista de Excel solo se abre para ver cómo quedó una ya enviada', () => {
    expect(seAbreASoporte('/habitaciones/importar', true)).toBe(true);
  });

  it('todo lo que sale en su menú se puede abrir', () => {
    const sede = {
      sedeId: 's',
      nombre: 'Centro',
      rol: 'soporte',
      permisos: PERMISOS_DE.soporte,
      modulos: [],
    } as const;
    const menu = armarMenu(entradasRegistradas, sede).map(({ ruta }) => ruta);
    expect(menu.length).toBeGreaterThan(5);
    expect(menu.filter((ruta) => !seAbreASoporte(ruta) && !seAbreASoporte(`${ruta}/`))).toEqual([]);
  });
});
