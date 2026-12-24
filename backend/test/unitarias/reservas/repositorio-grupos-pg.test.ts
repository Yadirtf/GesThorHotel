import { Dinero, type Fecha } from '@gesthor/dominio';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import type { SedeVendible } from '../../../src/modulos/empresas';
import type { HabitacionesVendibles } from '../../../src/modulos/habitaciones';
import { VenderGrupo } from '../../../src/modulos/reservas/aplicacion/vender-grupo';
import type { PrecioDeVenta } from '../../../src/modulos/reservas/aplicacion/precio-de-venta';
import { RepositorioGruposPg } from '../../../src/modulos/reservas/infraestructura/repositorio-grupos-pg';
import { pedidoGrupo } from './grupos-en-memoria';
import { quien, uuid } from './reservas-en-memoria';

/** Cuánto le cuesta a la base y cómo se leen sus rechazos (#93); las consultas se prueban en integración. */
const NOCHE = Dinero.dePesos(180_000n);
const FECHA = '2027-01-10' as Fecha;
const dialecto = new PgDialect();

/** Una base que anota cada sentencia; con `choque`, rechaza la escritura de esa tabla. */
function armar(choque?: { readonly tabla: string; readonly constraint: string; code?: string }) {
  const sentencias: string[] = [];
  const execute = (consulta: SQL) => {
    const texto = dialecto.sqlToQuery(consulta).sql.replace(/\s+/g, ' ').trim();
    sentencias.push(texto);
    if (choque && texto.startsWith(`INSERT INTO ${choque.tabla} `)) {
      const cause = { code: choque.code ?? '23505', constraint: choque.constraint };
      return Promise.reject(Object.assign(new Error('rechazada'), { cause }));
    }
    if (texto.startsWith('INSERT INTO grupos')) return Promise.resolve({ rows: [{ numero: 7 }] });
    if (texto.startsWith('INSERT INTO reservas')) {
      const rows = Array.from({ length: 20 }, (_, i) => ({ id: uuid(800 + i), numero: 1001 + i }));
      return Promise.resolve({ rows });
    }
    return Promise.resolve({ rows: [] });
  };
  const habitaciones = {
    retenerActivas: () =>
      Promise.resolve(new Map([[uuid(1), Array.from({ length: 20 }, (_, i) => uuid(100 + i))]])),
    fueraDeServicio: () => Promise.resolve([]),
  } as unknown as HabitacionesVendibles;
  const sede: SedeVendible = {
    retenerActiva: () => Promise.resolve(true),
    nombre: () => Promise.resolve('Centro'),
  };
  const repositorio = new RepositorioGruposPg(
    { ejecutar: (_, trabajo) => trabajo({ execute } as unknown as Transaccion) },
    habitaciones,
    sede,
  );
  const precio = {
    comprobar: (_: unknown, { habitaciones: pedidas }: { habitaciones: readonly unknown[] }) =>
      Promise.resolve({
        ok: true,
        valor: {
          precios: pedidas.map(() => ({ noches: [{ fecha: FECHA, precio: NOCHE }], total: NOCHE })),
          tipos: [],
          plan: null,
          hoy: FECHA,
        },
      }),
  } as unknown as PrecioDeVenta;
  const ahora = () => new Date('2027-01-05T15:00:00Z');
  const vender = async (cuantas: number) => {
    const pedidas = Array.from({ length: cuantas }, (_, i) => ({
      ...{ reservaId: uuid(800 + i), tipoId: uuid(1), personas: 2 },
    }));
    const pedido = pedidoGrupo({ habitaciones: pedidas });
    const r = await new VenderGrupo(repositorio, precio, { ahora }).crear(quien, pedido);
    return r.ok ? 'ok' : r.error.codigo;
  };
  return { sentencias, vender, repositorio };
}

describe('los grupos en la base', () => {
  it('vender veinte cuesta las mismas sentencias que vender dos: la sede entera espera', async () => {
    const [dos, veinte] = [armar(), armar()];
    expect(await dos.vender(2)).toBe('ok');
    expect(await veinte.vender(20)).toBe('ok');
    expect(veinte.sentencias).toHaveLength(dos.sentencias.length);
    const eventos = veinte.sentencias.filter((s) => s.startsWith('INSERT INTO plataforma.outbox'));
    expect(eventos).toHaveLength(1);
  });

  it.each([
    ['grupos', 'grupos_pkey', 'grupo.id_en_uso'],
    ['grupos', 'grupos_huesped', 'reserva.huesped_no_disponible'],
    ['reservas', 'reservas_pkey', 'reserva.id_en_uso'],
    ['estadias', 'estadias_sin_cruces', 'disponibilidad.agotada'],
  ])('si la base rechaza %s por %s responde %s', async (tabla, constraint, codigo) => {
    expect(await armar({ tabla, constraint }).vender(2)).toBe(codigo);
  });

  it('un rechazo que no se espera no se disfraza de respuesta', async () => {
    const otro = { tabla: 'reservas', constraint: 'reservas_numero', code: '23514' };
    await expect(armar(otro).vender(2)).rejects.toThrow('rechazada');
  });

  it('uno que no existe se lee como null, sin buscar sus reservas', async () => {
    const m = armar();
    expect(await m.repositorio.leer(contextoDe(quien), uuid(700))).toBeNull();
    expect(m.sentencias).toHaveLength(1);
    expect(await m.repositorio.vigentes(contextoDe(quien), FECHA, 51)).toEqual([]);
  });
});
