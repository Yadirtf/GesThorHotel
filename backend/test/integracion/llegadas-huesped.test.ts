import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import {
  codigo as codigoHuesped,
  pedido as huespedNuevo,
} from '../unitarias/huespedes/huespedes-en-memoria';
import { codigo } from './apoyo-habitaciones';
import { casos, documento, hotelConContacto } from './apoyo-huespedes';
import { alojable, llegar } from './apoyo-llegadas';
import { ejecutor } from './apoyo-reservas';

/** Quien llegó sin dar sus datos puede darlos después (#98), una sola vez. */
it('el huésped que faltaba se completa una vez, y la base tampoco deja cambiarlo', async () => {
  const { centro } = await hotelConContacto();
  const registrar = async () => {
    const h = huespedNuevo({ documento: documento() });
    expect(codigoHuesped(await casos().registrar.ejecutar(centro, h))).toBe('ok');
    return h.huespedId;
  };
  const [ana, beto] = [await registrar(), await registrar()];
  const { id } = await alojable(0, 2, centro);
  const llegadaId = randomUUID();
  const decir = async (huespedId: string | null) =>
    codigo(await llegar(id, { llegadaId, huespedId }, centro));
  expect(await decir(null)).toBe('ok');
  expect(await decir(ana)).toBe('ok');
  expect(await decir(beto)).toBe('llegada.id_en_uso');
  const cambiadas = await ejecutor.ejecutar(
    contextoDe(centro),
    async (tx) =>
      (await tx.execute(sql`UPDATE llegadas SET huesped_id = ${beto} WHERE id = ${llegadaId}`))
        .rowCount,
  );
  expect(cambiadas).toBe(0);
});
