import type { Fecha } from '@gesthor/dominio';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import type { SedeVendible } from '../../../src/modulos/empresas';
import type { HabitacionesVendibles } from '../../../src/modulos/habitaciones';
import { ApartarHabitaciones } from '../../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import { CambiarApartadas } from '../../../src/modulos/reservas/aplicacion/cambiar-apartadas';
import type { RepositorioEstadias } from '../../../src/modulos/reservas/aplicacion/puertos/estadias';
import { QuienResponde } from '../../../src/modulos/reservas/aplicacion/quien-responde';
import type { RepositorioGrupos } from '../../../src/modulos/reservas/aplicacion/puertos/grupos';
import type { PreciosDeEstadia } from '../../../src/modulos/reservas/aplicacion/puertos/precios-de-estadia';
import { RepositorioBloqueosPg } from '../../../src/modulos/reservas/infraestructura/repositorio-bloqueos-pg';
import { quien, uuid } from './reservas-en-memoria';

/** Cuánto le cuesta a la base apartar y cómo se leen sus rechazos (#93); las consultas se prueban en integración. */
const HOY = '2027-01-05' as Fecha;
const dialecto = new PgDialect();
const FILA = {
  ...{ bloqueoId: uuid(900), grupoId: uuid(700), entrada: '2027-01-10', salida: '2027-01-12' },
  ...{ hasta: '2027-01-08', soltado: false },
  habitaciones: [{ habitacionId: uuid(100), tipoId: uuid(1) }],
};

interface Base {
  /** La base rechaza la escritura de esa tabla. */
  readonly choque?: { readonly tabla: string; readonly constraint: string };
  readonly guardado?: boolean;
  /** Cuántas filas cambió la base. */
  readonly cambiadas?: number;
}
function armar({ choque, guardado = false, cambiadas = 1 }: Base = {}) {
  const sentencias: string[] = [];
  const execute = (consulta: SQL) => {
    const texto = dialecto.sqlToQuery(consulta).sql.replace(/\s+/g, ' ').trim();
    sentencias.push(texto);
    if (choque && texto.startsWith(`INSERT INTO ${choque.tabla} `)) {
      const cause = { code: '23505', constraint: choque.constraint };
      return Promise.reject(Object.assign(new Error('rechazada'), { cause }));
    }
    if (texto.startsWith('INSERT INTO grupos')) return Promise.resolve({ rows: [{ numero: 7 }] });
    if (texto.startsWith('SELECT g.huesped_id')) {
      return Promise.resolve({ rows: [{ responsableId: null, companiaId: null }] });
    }
    if (guardado && texto.includes('FROM bloqueos b') && !texto.includes('count(')) {
      return Promise.resolve({ rows: [FILA] });
    }
    return Promise.resolve({ rows: [], rowCount: cambiadas });
  };
  const ids = Array.from({ length: 50 }, (_, i) => uuid(100 + i));
  const habitaciones = {
    retenerActivas: () => Promise.resolve(new Map([[uuid(1), ids]])),
    fueraDeServicio: () => Promise.resolve([]),
  } as unknown as HabitacionesVendibles;
  const sede: SedeVendible = {
    retenerActiva: () => Promise.resolve(true),
    nombre: () => Promise.resolve('Centro'),
  };
  const repositorio = new RepositorioBloqueosPg(
    { ejecutar: (_, trabajo) => trabajo({ execute } as unknown as Transaccion) },
    habitaciones,
    sede,
  );
  const tipo = { tipoId: uuid(1), nombre: 'Doble', capacidad: 2, habitaciones: ids };
  const reloj = { ahora: () => new Date('2027-01-05T15:00:00Z') };
  const responde = new QuienResponde({ leer: () => Promise.resolve(new Map()) }, () =>
    Promise.resolve(null),
  );
  const apartar = new ApartarHabitaciones(
    repositorio,
    {} as RepositorioGrupos,
    { leer: () => Promise.resolve({ tipos: [tipo] }) } as unknown as RepositorioEstadias,
    { cotizar: () => Promise.resolve({ minimos: [] }) } as unknown as PreciosDeEstadia,
    responde,
    reloj,
  );
  return {
    ...{ sentencias, repositorio, cambiar: new CambiarApartadas(repositorio, responde, reloj) },
    apartar: async (cuantas: number) => {
      const { bloqueoId, grupoId, entrada, salida, hasta } = FILA;
      const r = await apartar.ejecutar(quien, {
        ...{
          bloqueoId,
          grupoId,
          entrada,
          salida,
          hasta,
          responsable: { responsableId: null, companiaId: null },
        },
        habitaciones: [{ tipoId: uuid(1), cuantas }],
      });
      return r.ok ? 'ok' : r.error.codigo;
    },
  };
}

describe('lo apartado en la base', () => {
  it('apartar cincuenta cuesta las mismas sentencias que apartar una', async () => {
    const [una, cincuenta] = [armar(), armar()];
    expect(await una.apartar(1)).toBe('ok');
    expect(await cincuenta.apartar(50)).toBe('ok');
    expect(cincuenta.sentencias).toHaveLength(una.sentencias.length);
  });

  it.each([
    ['bloqueos', 'bloqueos_pkey', 'bloqueo.id_en_uso'],
    ['habitaciones_apartadas', 'estadias_sin_cruces', 'disponibilidad.agotada'],
    ['grupos', 'grupos_pkey', 'grupo.id_en_uso'],
  ])('si la base rechaza %s por %s responde %s', async (tabla, constraint, codigo) => {
    expect(await armar({ choque: { tabla, constraint } }).apartar(2)).toBe(codigo);
  });

  it('un rechazo que no se espera no se disfraza de respuesta', async () => {
    const choque = { tabla: 'bloqueos', constraint: 'otra' };
    await expect(armar({ choque }).apartar(1)).rejects.toThrow('rechazada');
  });

  it('si vence justo antes de guardar, la base no cambia nada y se dice', async () => {
    const plazo = { hasta: '2027-01-09', hastaVista: '2027-01-08' };
    const bien = armar({ guardado: true });
    expect(await bien.cambiar.cambiarPlazo(quien, uuid(900), plazo)).toMatchObject({ ok: true });
    const tarde = armar({ guardado: true, cambiadas: 0 });
    expect(await tarde.cambiar.cambiarPlazo(quien, uuid(900), plazo)).toMatchObject({
      error: { codigo: 'bloqueo.ya_liberado' },
    });
  });

  it('lo vivo de un grupo se lee en una sentencia', async () => {
    const m = armar({ guardado: true });
    expect(await m.repositorio.vivosDe(contextoDe(quien), uuid(700), HOY)).toEqual([FILA]);
    expect(m.sentencias).toHaveLength(1);
  });
});
