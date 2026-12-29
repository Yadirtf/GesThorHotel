import { Dinero } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import {
  conRecibido,
  leerTurnos,
} from '../../../src/modulos/folios/infraestructura/leer-turnos-caja';

const ABIERTA = '00000000-0000-4000-8000-00000000000a';
const CERRADA = '00000000-0000-4000-8000-00000000000b';
const PERSONA = '00000000-0000-4000-8000-0000000000c1';
const ABRIO = '2026-12-24T13:00:00.000Z';
const CERRO = '2026-12-24T23:00:00.000Z';

const turno = { abiertoPor: PERSONA, abiertoEn: ABRIO, base: '50000.00' };
const abierta = { ...turno, id: ABIERTA, cerradoPor: null, cerradoEn: null };
const cerrada = { ...turno, id: CERRADA, cerradoPor: PERSONA, cerradoEn: CERRO };

/** Responde a cada consulta, en orden, con las filas dadas, y cuenta cuántas se hicieron. */
function base(...respuestas: readonly (readonly object[])[]) {
  const pendientes = [...respuestas];
  const consultas: unknown[] = [];
  const execute = (consulta: unknown) => {
    consultas.push(consulta);
    return Promise.resolve({ rows: pendientes.shift() ?? [] });
  };
  return { tx: { execute } as unknown as Transaccion, consultas };
}

const pesos = (texto: string) => {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error(texto);
  return leido.valor;
};

describe('leerTurnos', () => {
  it('de una caja abierta no busca el conteo', async () => {
    const { tx, consultas } = base([abierta]);
    const [leida] = await leerTurnos(tx, sql``);
    expect(leida).toEqual({
      ...{ id: ABIERTA, abiertoPor: PERSONA, abiertoEn: new Date(ABRIO) },
      ...{ base: pesos('50000.00'), cierre: null },
    });
    expect(consultas).toHaveLength(1);
  });

  it('a cada caja cerrada le da su conteo, y no el de otra', async () => {
    const renglon = { medio: 'efectivo', esperado: '80000.00', contado: '70000.00' };
    const { tx } = base(
      [abierta, cerrada],
      [
        { ...renglon, turnoId: CERRADA, motivo: 'vueltas' },
        { ...renglon, turnoId: ABIERTA, motivo: null },
      ],
    );
    const [sinCerrar, suya] = await leerTurnos(tx, sql``);
    expect(sinCerrar?.cierre).toBeNull();
    expect(suya?.cierre).toEqual({
      ...{ cerradoPor: PERSONA, cerradoEn: new Date(CERRO) },
      renglones: [
        {
          ...{ medio: 'efectivo', motivo: 'vueltas' },
          ...{ esperado: pesos('80000.00'), contado: pesos('70000.00') },
        },
      ],
    });
  });

  it('un monto ilegible no se muestra como otro', async () => {
    const { tx } = base([{ ...abierta, base: 'NaN' }]);
    await expect(leerTurnos(tx, sql``)).rejects.toThrow('monto ilegible');
  });
});

describe('conRecibido', () => {
  it('sin cajas no pregunta nada', async () => {
    const { tx, consultas } = base();
    expect(await conRecibido(tx, [])).toEqual([]);
    expect(consultas).toHaveLength(0);
  });

  it('lo que no recibió un medio es cero, y puede quedar en contra por una devolución', async () => {
    const { tx } = base(
      [abierta],
      [
        { turnoId: ABIERTA, medio: 'efectivo', suma: '-20000.00' },
        { turnoId: CERRADA, medio: 'nequi', suma: '90000.00' },
      ],
    );
    const [leida] = await conRecibido(tx, await leerTurnos(tx, sql``));
    expect(leida?.recibido.efectivo).toEqual(pesos('-20000.00'));
    expect(leida?.recibido.nequi).toEqual(Dinero.cero());
  });
});
