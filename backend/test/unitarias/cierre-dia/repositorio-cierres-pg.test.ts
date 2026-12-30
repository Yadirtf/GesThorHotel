import type { Fecha } from '@gesthor/dominio';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { CerrarDia } from '../../../src/modulos/cierre-dia/aplicacion/cerrar-dia';
import { RepositorioCierresPg } from '../../../src/modulos/cierre-dia/infraestructura/repositorio-cierres-pg';
import { cuentasParaElCierrePg } from '../../../src/modulos/folios/infraestructura/cuentas-para-el-cierre-pg';
import type { HabitacionesVendibles } from '../../../src/modulos/habitaciones';
import { pendientesDelDiaPg } from '../../../src/modulos/reservas/infraestructura/pendientes-del-dia-pg';
import { quien, uuid } from '../reservas/reservas-en-memoria';

/** Cuánto le cuesta a la base cerrar el día (#109) y en qué orden; las consultas se prueban en integración. */
const AHORA = new Date('2027-02-05T08:00:00-05:00');
const [ANTIER, AYER] = ['2027-02-03', '2027-02-04'];
const dialecto = new PgDialect();
const filaReserva = (id: string) => ({
  ...{ reservaId: id, numero: 1, entrada: AYER, salida: '2027-02-06', total: '200000.00' },
  ...{ motivo: null, penalidad: null, llegadaId: null, grupoId: null, salidaId: null },
});

/** Una base con esas llegadas sin resolver, que anota cada sentencia. */
function armar(ids: readonly string[]) {
  const sentencias: string[] = [];
  const responder = (texto: string): object[] => {
    if (texto.includes('max(fecha)')) return [{ ultimo: ANTIER }];
    if (texto.startsWith('WITH r AS')) return ids.map(filaReserva);
    if (texto.includes('JOIN politicas_sede')) {
      const politica = { numero: 1, horaEntrada: '15:00', diasCancelacionGratis: 1 };
      return ids.map((id) => ({ id, ...politica, noReembolsableDesde: null }));
    }
    if (texto.includes('llegadaDeshecha')) {
      return ids.map((reservaId) => ({ reservaId, entrada: AYER, llegadaDeshecha: false }));
    }
    if (texto.includes('llegada_id IS NULL')) {
      const comun = { habitacionId: 'h', entrada: AYER, cuantas: ids.length };
      return ids.map((reservaId) => ({ reservaId, ...comun }));
    }
    if (texto.includes('salida_id IS NULL')) {
      return [{ reservaId: uuid(99), habitacionId: 'h', cuantas: 1 }];
    }
    if (texto.includes('JOIN movimientos_folio')) return [{ id: ids[0] }];
    if (texto.includes('FROM turnos_caja')) {
      return [{ abiertaPor: 'c', abiertaEn: AHORA.toISOString(), cuantas: 1 }];
    }
    return [];
  };
  const execute = (consulta: SQL) => {
    const texto = dialecto.sqlToQuery(consulta).sql.replace(/\s+/g, ' ').trim();
    sentencias.push(texto);
    return Promise.resolve({ rows: responder(texto), rowCount: ids.length });
  };
  const habitaciones = {
    activas: () => Promise.resolve([{ habitaciones: ['h'] }]),
    plano: () => Promise.resolve({ habitaciones: [{ habitacionId: 'h', numero: '101' }] }),
  } as unknown as HabitacionesVendibles;
  const repositorio = new RepositorioCierresPg(
    { ejecutar: (_contexto, trabajo) => trabajo({ execute } as unknown as Transaccion) },
    pendientesDelDiaPg,
    cuentasParaElCierrePg,
    habitaciones,
  );
  const cerrar = (hasta = AYER) =>
    new CerrarDia(repositorio, { ahora: () => AHORA }).ejecutar(quien, {
      ...{ desde: hasta, hasta },
      noLlegaron: ids.map((reservaId) => ({
        ...{ reservaId, penalidadVista: '40000.00', senalesVistas: true },
      })),
    });
  return { sentencias, repositorio, cerrar };
}
const muchas = Array.from({ length: 100 }, (_, i) => uuid(i + 1));

describe('lo que le cuesta a la base cerrar el día', () => {
  it('lo mismo con una marca que con cien, y primero los dos turnos', async () => {
    const [una, cien] = [armar([uuid(1)]), armar(muchas)];
    expect((await una.cerrar()).ok).toBe(true);
    expect((await cien.cerrar()).ok).toBe(true);
    expect(cien.sentencias).toHaveLength(una.sentencias.length);
    expect(cien.sentencias.slice(0, 2).every((s) => s.includes('pg_advisory_xact_lock'))).toBe(
      true,
    );
    const escrituras = cien.sentencias.flatMap(
      (s) => /^(?:INSERT INTO|UPDATE) [\w.]+/.exec(s)?.[0] ?? [],
    );
    expect(escrituras).toEqual([
      ...['INSERT INTO cancelaciones', 'UPDATE estadias', 'INSERT INTO plataforma.outbox'],
      ...['INSERT INTO cierres_dia', 'INSERT INTO plataforma.outbox'],
    ]);
  });

  it('repetirlo solo lee', async () => {
    const { cerrar, sentencias } = armar([uuid(1)]);
    // La base dice que esa reserva sigue en pie: la marca no se había aplicado.
    expect(await cerrar(ANTIER)).toMatchObject({ error: { codigo: 'cierre.ya_cerrado' } });
    expect(sentencias.some((s) => /^(INSERT|UPDATE)/.test(s))).toBe(false);
  });

  it('lee lo pendiente con su habitación, su cobro y sus señales', async () => {
    const { repositorio } = armar([uuid(1), uuid(2)]);
    const contexto = { empresaId: 'e', sedeActivaId: 's' } as never;
    const { ultimo, pendientes } = await repositorio.leer(contexto, AHORA, () => AYER as Fecha);
    expect(ultimo).toBe(ANTIER);
    expect(pendientes.llegadas.primeras.map((l) => [l.habitacion, l.conSenales])).toEqual([
      ['101', true],
      ['101', false],
    ]);
    expect(pendientes.llegadas.primeras[0]?.noLlego?.penalidad.aTexto()).toBe('40000.00');
    expect(pendientes.llegadas.primeras[0]?.noLlego?.hastaCuando).toBe('2027-02-11');
    expect([pendientes.salidas.cuantas, pendientes.cajas.primeras[0]?.abiertaEn]).toEqual([
      1,
      AHORA,
    ]);
  });
});
