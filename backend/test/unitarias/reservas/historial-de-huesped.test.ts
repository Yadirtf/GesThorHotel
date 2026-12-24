import { beforeEach, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { RolEfectivo } from '../../../src/compartido/dominio/permisos';
import { HistorialDeHuesped } from '../../../src/modulos/reservas/aplicacion/historial-de-huesped';
import { ANA, quien, RETIRADO, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** El historial de un huésped (#84), en memoria. */
const [CENTRO, PLAYA] = [uuid(92), uuid(93)] as const;
const con = (centro: RolEfectivo, playa: RolEfectivo) =>
  ({
    ...quien,
    acceso: {
      ...quien.acceso,
      sedes: [
        { sedeId: CENTRO, nombre: 'Centro', rol: centro },
        { sedeId: PLAYA, nombre: 'Playa', rol: playa },
      ],
    },
  }) as Solicitante;
let sede: ReturnType<typeof sedeEnMemoria>;
beforeEach(() => {
  sede = sedeEnMemoria();
});

describe('historial de un huésped', () => {
  it('dice sede, tipo y total, de la más reciente a la más antigua', async () => {
    for (const [n, mes] of ['02', '05'].entries()) {
      const fechas = { entrada: `2027-${mes}-10`, salida: `2027-${mes}-12` };
      const r = await sede.crear.ejecutar(quien, {
        ...{ reservaId: uuid(n + 1), tipoId: uuid(1), ...fechas, personas: 2 },
        ...{
          huespedId: ANA,
          planId: null,
          companiaId: null,
          habitacionId: null,
          totalVisto: '360000.00',
        },
      });
      expect(r.ok).toBe(true);
    }
    const r = await sede.historial.ejecutar(con('recepcion', 'recepcion'), ANA);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.hayMas).toBe(false);
    expect(r.valor.reservas.map((v) => [v.numero, v.sede, v.tipo, v.total.aTexto()])).toEqual([
      [1002, 'Centro', 'Doble', '360000.00'],
      [1001, 'Centro', 'Doble', '360000.00'],
    ]);
  });

  it('solo pregunta por las sedes donde la persona lleva reservas', async () => {
    const pedidas: (readonly string[])[] = [];
    const historial = new HistorialDeHuesped(
      {
        deHuesped: ({ sedesPermitidas }: { sedesPermitidas: readonly string[] }) => {
          pedidas.push(sedesPermitidas);
          return Promise.resolve([]);
        },
      } as never,
      { leer: () => Promise.resolve(new Map()) },
      {
        leer: () =>
          Promise.resolve(new Map([[ANA, { nombre: 'Ana', autoriza: true, cubreCompania: true }]])),
      },
    );
    await historial.ejecutar(con('recepcion', 'contador'), ANA);
    await historial.ejecutar(con('dueno', 'dueno'), ANA);
    expect(pedidas).toEqual([[CENTRO], [CENTRO, PLAYA]]);
  });

  it('sin autorización, o si no existe, no entrega nada', async () => {
    const codigo = async (id: string) => {
      const r = await sede.historial.ejecutar(con('recepcion', 'recepcion'), id);
      return r.ok ? 'ok' : r.error.codigo;
    };
    expect(await codigo(RETIRADO)).toBe('reserva.historial_bloqueado');
    expect(await codigo(uuid(999))).toBe('reserva.huesped_no_encontrado');
  });
});
