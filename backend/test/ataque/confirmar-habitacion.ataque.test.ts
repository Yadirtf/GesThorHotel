import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado, apartar, liberar, pedidoBloqueo, sinTocar } from './apoyo-bloqueos';
import { cancelar, cuerpo, limpiar, mover } from './apoyo-cambios';
import {
  confirmado,
  confirmar,
  enBase,
  habitacionDe,
  integros,
  lote,
  niega,
  pendientes,
  sinFuga,
} from './apoyo-confirmar';
import { buscar, dia, libres } from './apoyo-disponibilidad';
import { dejar, personalCon } from './apoyo-estados';
import { porTurnos, ver } from './apoyo-grupos';
import { HABITACIONES, registroDesde, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como, SEDES } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Qué pasa después con la habitación confirmada (#93, ADR-0027 punto 23, ADR-0018 punto 5). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let repara: Llamar;
const quien = porTurnos(() => personal);

usarIpsDesde(15616);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(12);
  repara = (await personalCon('mantenimiento')).llamar;
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const quedan = async (tipoId: string): Promise<number | undefined> =>
  libres(await quien()('GET', buscar(dia(10), dia(12))))[tipoId];
const apagar = (id: string | undefined) => dueno('POST', `${HABITACIONES}/${id}/desactivar`);
const HOY = { entrada: dia(0), salida: dia(1), hasta: dia(0) };
const NOCHE_DE_HOY = { entrada: dia(0), salida: dia(1), totalVisto: '120000.00' };

describe('cancelar una confirmada', () => {
  it('vuelve a la venta y no a lo apartado; la compra otra persona una sola vez', async () => {
    const { tipoId } = await enVenta(dueno, 2);
    const l = await lote(quien(), tipoId, 2);
    const { ids } = await confirmado(quien(), l);
    const id = ids[0] ?? '';
    const suya = await habitacionDe(id);
    sinFuga(await cancelar(quien(), id), 200, 'cancelar');
    expect(pendientes(await ver(quien(), l.grupoId))).toBe(1);
    expect(await quedan(tipoId)).toBe(1);
    const { p } = await vendida(quien(), tipoId);
    expect(await habitacionDe(p.reservaId)).toBe(suya);
    await sinTocar(async () => {
      sinFuga(await reservar(quien(), pedido(tipoId)), 409, 'la que sigue apartada');
    });
    // Liberar el resto suelta solo lo que faltaba.
    sinFuga(await liberar(quien(), l.bloqueoId), 200, 'liberar');
    expect(await quedan(tipoId)).toBe(1);
  });

  it('se puede apartar de nuevo para otro grupo, y el lote de antes no la recupera', async () => {
    const { tipoId } = await enVenta(dueno, 1);
    const l = await lote(quien(), tipoId);
    const { ids } = await confirmado(quien(), l);
    sinFuga(await cancelar(quien(), ids[0] ?? ''), 200, 'cancelar');
    const nuevo = await lote(quien(), tipoId);
    await sinTocar(async () => {
      niega(await confirmar(quien(), l), 409, 'bloqueo.ya_liberado');
      sinFuga(await apartar(quien(), pedidoBloqueo(tipoId)), 409, 'no quedan');
    });
    await confirmado(quien(), nuevo);
  });

  it('mover la confirmada a otra habitación deja libre la suya, sin volver al lote', async () => {
    const { tipoId, ids: habitaciones } = await enVenta(dueno, 3);
    const l = await lote(quien(), tipoId, 2);
    const { ids } = await confirmado(quien(), l);
    const id = ids[0] ?? '';
    const [ocupada] = (await enBase(l.bloqueoId)).apartadas;
    niega(
      await mover(quien(), id, cuerpo(ocupada ?? '')),
      409,
      'reserva.habitacion_ocupada',
      'a la que su grupo aún tiene apartada',
    );
    const suya = await habitacionDe(id);
    const libre = habitaciones.find((h) => h !== suya && h !== ocupada) ?? '';
    sinFuga(await mover(quien(), id, cuerpo(libre)), 200, 'mover');
    expect(await quedan(tipoId)).toBe(1);
    const { p } = await vendida(quien(), tipoId);
    expect(await habitacionDe(p.reservaId)).toBe(suya);
  });
});

describe('apagarla o cambiarle el tipo', () => {
  it('confirmada no se desactiva, ni su sede; cancelada sí', async () => {
    const { tipoId, ids: habitaciones } = await enVenta(dueno, 1);
    const { ids } = await confirmado(quien(), await lote(quien(), tipoId));
    await sinTocar(async () => {
      niega(await apagar(habitaciones[0]), 409, 'habitacion.con_reservas');
      const sede = await dueno('POST', `${SEDES}/${hotelA.sedeId}/desactivar`);
      expect(sede.estado, sede.texto).toBe(409);
      sinFuga(await dueno('DELETE', `${HABITACIONES}/${habitaciones[0]}`), 409, 'eliminar');
      sinFuga(await dueno('DELETE', `${TIPOS}/${tipoId}`), 409, 'eliminar el tipo');
    });
    sinFuga(await cancelar(quien(), ids[0] ?? ''), 200, 'cancelar');
    sinFuga(await apagar(habitaciones[0]), 204, 'desactivar');
  });

  it('a una apartada no se le cambia el tipo que se prometió; confirmada, sí', async () => {
    const { tipoId, ids: habitaciones } = await enVenta(dueno, 1);
    const otro = await enVenta(dueno, 1);
    const l = await lote(quien(), tipoId);
    const cambiar = () =>
      dueno('PATCH', `${HABITACIONES}/${habitaciones[0]}`, { tipoId: otro.tipoId });
    await sinTocar(async () => {
      niega(await cambiar(), 409, 'habitacion.apartada');
    });
    const { ids } = await confirmado(quien(), l);
    expect(await habitacionDe(ids[0] ?? '')).toBe(habitaciones[0]);
    sinFuga(await cambiar(), 200, 'cambiar el tipo');
  });
});

describe('fuera de servicio', () => {
  it('llegando otro día se deja para el final, y se puede confirmar', async () => {
    const { tipoId } = await enVenta(dueno, 2);
    const l = await lote(quien(), tipoId, 2);
    const [dañada = ''] = (await enBase(l.bloqueoId)).apartadas;
    await dejar(repara, dañada, 'fuera-de-servicio');
    const { ids } = await confirmado(quien(), l);
    expect(await habitacionDe(ids[0] ?? '')).not.toBe(dañada);
    await confirmado(quien(), l);
  });

  it('llegando hoy no se vende, tampoco confirmándola (ADR-0018, punto 5)', async () => {
    const { tipoId, ids: habitaciones } = await enVenta(dueno, 1);
    const { p } = await apartado(quien(), tipoId, 1, HOY);
    await dejar(repara, habitaciones[0] ?? '', 'fuera-de-servicio');
    const l = { bloqueoId: p.bloqueoId, grupoId: p.grupoId, tipoId };
    await sinTocar(async () => {
      sinFuga(await reservar(quien(), pedido(tipoId, NOCHE_DE_HOY)), 409, 'suelta');
      sinFuga(await confirmar(quien(), l, 1, NOCHE_DE_HOY), 409, 'confirmar');
    });
  });
});

it('todo quedó completo y sin errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
