import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado, guardado, liberar, sinFuga, sinTocar, vencer } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { comoRol, dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#93): ni revivir lo vencido ni cruzar lo vendido con lo apartado. */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const SIN_PERMISO = '42501';
const FUERA_DE_RANGO = '23514';
const CRUCE = '23P01';
let mio: TipoSembrado;
let rosa: Llamar;
let vivo: { bloqueoId: string; grupoId: string };

usarIpsDesde(14080);
beforeAll(async () => {
  await limpiar();
  mio = await enVenta(await como('dueno'), 6);
  rosa = (await recepcionistas(1))[0]!.llamar;
  vivo = (await apartado(rosa, mio.tipoId)).p;
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const BLOQUEO = `INSERT INTO public.bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID(), grupo: vivo.grupoId },
    ...{ entrada: dia(10), salida: dia(12), hasta: dia(5) },
    ...cambios,
  });
const APARTADA = `INSERT INTO public.habitaciones_apartadas (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
                  VALUES ($1, $2, $3, $4, $5)`;
const RESERVA = `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
                 VALUES ($1, $2, $3, $4, $5, 2, 1)`;
const ESTADIA = `INSERT INTO public.estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
                 VALUES ($1, $2, gen_random_uuid(), $3, $4, $5, $6)`;
const REVIVIR = 'UPDATE public.bloqueos SET soltado = false, hasta = $2 WHERE id = $1';
const deHabitacion = async (bloqueoId: string): Promise<string> =>
  (
    await consultar<{ id: string }>(
      'SELECT habitacion_id AS id FROM habitaciones_apartadas WHERE bloqueo_id = $1',
      [bloqueoId],
    )
  )[0]?.id ?? '';

describe('integridad', () => {
  it('fechas fuera de regla: la base las rechaza', () =>
    sinTocar(async () => {
      for (const cambio of [
        { salida: dia(10) },
        { salida: dia(42) },
        { hasta: dia(11) },
        { entrada: '2019-01-01', salida: '2019-01-02', hasta: '2019-01-01' },
        { entrada: '2100-12-31', salida: '2101-01-02' },
      ])
        expect(await resultadoSql(enCentro, BLOQUEO, fila(cambio))).toBe(FUERA_DE_RANGO);
      const pasado = 'UPDATE public.bloqueos SET hasta = entrada + 1 WHERE id = $1';
      expect(await resultadoSql(enCentro, pasado, [vivo.bloqueoId])).toBe(FUERA_DE_RANGO);
    }));

  it('lo vencido o liberado no revive, ni con ON CONFLICT', async () => {
    const [{ p: vencido }, { p: suelto }] = [
      await apartado(rosa, mio.tipoId),
      await apartado(rosa, mio.tipoId),
    ];
    await vencer(vencido.bloqueoId);
    sinFuga(await liberar(rosa, suelto.bloqueoId), 200, 'liberar');
    await sinTocar(async () => {
      for (const { bloqueoId } of [vencido, suelto]) {
        expect(await resultadoSql(enCentro, REVIVIR, [bloqueoId, dia(6)])).toBe(0);
        const cola = ` ON CONFLICT (empresa_id, sede_id, id) DO UPDATE SET soltado = false, hasta = excluded.hasta`;
        expect(await resultadoSql(enCentro, BLOQUEO + cola, fila({ id: bloqueoId }))).toBe(
          SIN_PERMISO,
        );
      }
    });
    expect((await guardado(suelto.bloqueoId))?.soltado).toBe(true);
  });

  it('meter en un bloqueo una habitación vendida o ya apartada, o vender lo apartado: 23P01', async () => {
    const { p } = await vendida(rosa, mio.tipoId);
    const [estadia] = await consultar<{ habitacion: string }>(
      'SELECT habitacion_id AS habitacion FROM estadias WHERE reserva_id = $1',
      [p.reservaId],
    );
    const tomada = await deHabitacion(vivo.bloqueoId);
    await sinTocar(async () => {
      for (const habitacion of [tomada, estadia?.habitacion]) {
        const id = randomUUID();
        const intento = comoRol(enCentro, async (c) => {
          await c.query(BLOQUEO, fila({ id }));
          await c.query(APARTADA, [empresaId, centro, id, habitacion, mio.tipoId]);
        });
        await expect(intento).rejects.toMatchObject({ code: CRUCE });
      }
      const mover = 'UPDATE public.estadias SET habitacion_id = $2 WHERE reserva_id = $1';
      expect(await resultadoSql(enCentro, mover, [p.reservaId, tomada])).toBe(CRUCE);
    });
  });

  it('ocultar las sedes del contexto no deja vender lo apartado', async () => {
    const tomada = await deHabitacion(vivo.bloqueoId);
    await sinTocar(async () => {
      for (const sedes of [[centro], [], [playa]]) {
        const reserva = randomUUID();
        const intento = comoRol({ ...enCentro, sedes }, async (c) => {
          await c.query(RESERVA, [empresaId, centro, reserva, 9001, mio.tipoId]);
          await c.query(ESTADIA, [empresaId, centro, tomada, dia(10), dia(12), reserva]);
        });
        await expect(intento, `sedes [${sedes.join()}]`).rejects.toMatchObject({ code: CRUCE });
      }
    });
  });
});
