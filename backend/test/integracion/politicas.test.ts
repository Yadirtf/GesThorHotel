import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { GestionarPoliticas } from '../../src/modulos/reservas/aplicacion/gestionar-politicas';
import {
  POLITICA_POR_DEFECTO,
  type PoliticaSede,
} from '../../src/modulos/reservas/dominio/politica-sede';
import {
  fijarPoliticaVigente,
  RepositorioPoliticasPg,
} from '../../src/modulos/reservas/infraestructura/politicas-pg';
import { turnoDeReservas } from '../../src/modulos/reservas/infraestructura/turno-de-reservas';
import { codigo, type Hotel, hotelNuevo, s } from './apoyo-habitaciones';

/** Políticas de la sede sobre la base real (#70), con un hotel nuevo por prueba. */
const otroEjecutor = (): EjecutorEmpresa => ({
  ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t),
});
const ejecutor = otroEjecutor();
const reloj = { ahora: () => new Date() };
/** Dos instancias: cada una con sus turnos en memoria, como dos procesos de la API. */
const [una, otra] = [1, 2].map(
  () => new GestionarPoliticas(new RepositorioPoliticasPg(otroEjecutor()), reloj),
) as [GestionarPoliticas, GestionarPoliticas];
const con = (cambios: Partial<PoliticaSede> = {}) => ({ ...POLITICA_POR_DEFECTO, ...cambios });

let hotel: Hotel;
let sede: { empresaId: string; sedeId: string };
beforeAll(async () => {
  hotel = await hotelNuevo();
  sede = sedeDe(hotel.centro);
});

const sedeDe = (de: Solicitante) => ({
  empresaId: de.empresaId,
  sedeId: de.acceso.sedeActivaId,
});
/** Como lo hará la reserva (#80): con el turno de reservas de la sede. */
const fijar = (de: Solicitante) =>
  turnoDeReservas(ejecutor).ejecutar(contextoDe(de), fijarPoliticaVigente);
const versiones = async (de: Solicitante) =>
  (
    await s.admin.pool.query<{ numero: number }>(
      'SELECT * FROM politicas_sede WHERE sede_id = $1 ORDER BY numero',
      [de.acceso.sedeActivaId],
    )
  ).rows;
const eventosDe = async (de: Solicitante) =>
  (
    await s.admin.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM plataforma.outbox
        WHERE sede_id = $1 AND tipo = 'reservas.politicas-definidas'`,
      [de.acceso.sedeActivaId],
    )
  ).rows[0]!.n;

describe('versiones de las políticas', () => {
  it('cada cambio es una fila nueva; las anteriores quedan intactas y otra sede no se entera', async () => {
    const quien = hotel.centro;
    expect(await una.vigente(quien)).toEqual({ ...con(), numero: 0 });
    expect(codigo(await una.definir(quien, 0, con({ diasCancelacionGratis: 7 })))).toBe('ok');
    const [primera] = await versiones(quien);
    const cambio = con({ horaEntrada: '14:00', horaSalida: '11:00', recibeNinos: false });
    expect(codigo(await una.definir(quien, 1, cambio))).toBe('ok');
    expect(await una.vigente(quien)).toEqual({ ...cambio, numero: 2 });
    expect((await versiones(quien))[0]).toEqual(primera);
    expect(await una.vigente(hotel.playa)).toMatchObject({ numero: 0 });
    expect(await eventosDe(quien)).toBe(2);
  });

  it('dos administradores a la vez: uno guarda y el otro se entera', async () => {
    const { centro } = await hotelNuevo();
    const r = await Promise.all([
      una.definir(centro, 0, con({ recibeMascotas: true })),
      otra.definir(centro, 0, con({ recibeNinos: false })),
    ]);
    expect(r.map(codigo).sort()).toEqual(['ok', 'politicas.version_vieja']);
    expect(await versiones(centro)).toHaveLength(1);
    expect(await eventosDe(centro)).toBe(1);
  });

  it('las primeras reservas fijan las de por defecto una sola vez, sin evento', async () => {
    const { centro } = await hotelNuevo();
    const r = await Promise.all([fijar(centro), fijar(centro), fijar(centro)]);
    expect(r).toEqual(Array(3).fill({ ...con(), numero: 1 }));
    expect(await versiones(centro)).toHaveLength(1);
    expect(await eventosDe(centro)).toBe(0);
    // Quien tenía la pantalla abierta con la versión 0 vio esto mismo.
    expect(codigo(await una.definir(centro, 0, con({ recibeMascotas: true })))).toBe('ok');
    expect(await fijar(centro)).toMatchObject({ numero: 2, recibeMascotas: true });
  });

  it('la base rechaza horas, plazos y sedes imposibles aunque se escriba por fuera', async () => {
    const insertar = (entrada: string, salida: string, dias: number | null, sedeId = sede.sedeId) =>
      s.admin.pool.query(
        `INSERT INTO politicas_sede VALUES ($1, $2, 99, $3, $4, $5, true, false)`,
        [sede.empresaId, sedeId, entrada, salida, dias],
      );
    for (const [entrada, salida] of [
      ['12:00', '13:00'],
      ['24:00', '12:00'],
      ['15:30', '12:00'],
      ['15:00', '11:30'],
      ['15:00:01', '12:00'],
    ] as const) {
      await expect(insertar(entrada, salida, null)).rejects.toMatchObject({
        constraint: 'politicas_sede_horas',
      });
    }
    await expect(insertar('15:00', '12:00', 2)).rejects.toMatchObject({
      constraint: 'politicas_sede_cancelacion',
    });
    await expect(insertar('15:00', '12:00', 1, randomUUID())).rejects.toMatchObject({
      constraint: 'politicas_sede_de_sede',
    });
  });
});
