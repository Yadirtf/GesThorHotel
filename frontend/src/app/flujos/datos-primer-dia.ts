import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores } from './app-falsa';
import { ANA, equipo, SEDE_A } from './datos-equipo';
import { CENTRO, DOBLE, VACIO } from './datos-habitaciones';
import { SIN_TARIFAS } from './datos-tarifas';

// Un hotel recién registrado, de una sola persona (solo pruebas).
export const OPERA = ['habitaciones.gestionar', 'tarifas.gestionar', 'reservas.gestionar'];
const DUENO = [...OPERA, 'sedes.gestionar', 'equipo.ver', 'equipo.gestionar'];
export const INVENTARIO = 'GET /api/v1/habitaciones';
export const TARIFAS = 'GET /api/v1/tarifas';
export const SEDES = 'GET /api/v1/sedes';
export const EQUIPO = 'GET /api/v1/equipo';
const INVITACIONES = 'GET /api/v1/equipo/invitaciones';
const CON_PRECIO = {
  ...SIN_TARIFAS,
  base: [{ tipoId: DOBLE, precio: '120000.00', porPersonas: null }],
};

export const hotel = (extra: Manejadores = {}, permisos = DUENO): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () =>
    exito({
      miembroId: ANA,
      esDueno: permisos === DUENO,
      sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'administrador', permisos }],
    }),
  [INVENTARIO]: () => exito(VACIO),
  [TARIFAS]: () => exito(SIN_TARIFAS),
  [SEDES]: () =>
    exito({
      sedes: [
        {
          sedeId: SEDE_A,
          nombre: 'Centro',
          municipio: { codigo: '86885', nombre: 'Villagarzón' },
          rnt: null,
          estado: 'activa',
        },
      ],
    }),
  [EQUIPO]: () => exito({ miembros: equipo.miembros.filter((m) => m.miembroId === ANA) }),
  [INVITACIONES]: () => exito({ invitaciones: [] }),
  ...extra,
});
export const OPERANDO = { [INVENTARIO]: () => exito(CENTRO), [TARIFAS]: () => exito(CON_PRECIO) };
