/** Avisos de Wompi (#76) sobre la base real: sin sesión, la referencia dice de quién es el pago. */
import { beforeAll, describe, expect, it } from 'vitest';
import { s } from './apoyo-habitaciones';
import {
  alertas,
  aprobada,
  atender,
  confirmar,
  eventos,
  ordenes,
  pagos,
  prepararCobros,
} from './apoyo-ordenes-plan';

let c: Awaited<ReturnType<typeof prepararCobros>>;
beforeAll(async () => {
  c = await prepararCobros();
});

describe('avisos de Wompi en la base', () => {
  it('el aviso paga la orden de su empresa y queda a nombre de quien abrió el pago', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    expect(await atender.ejecutar(aprobada(referencia, total))).toBe('atendido');
    expect(await ordenes.leer(c.hotel, ordenId)).toMatchObject({ estado: 'pagada' });
    const { rows } = await s.admin.pool.query(
      `SELECT empresa_id, sede_id, usuario_id FROM public.auditoria WHERE carga->>'ordenId' = $1`,
      [ordenId],
    );
    const { empresaId, sedeActivaId, usuarioId } = c.hotel;
    expect(rows).toEqual([{ empresa_id: empresaId, sede_id: sedeActivaId, usuario_id: usuarioId }]);
  });

  it('avisos repetidos y la pantalla a la vez dejan un solo hecho', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    const tx = aprobada(referencia, total);
    await Promise.all([
      ...[1, 2, 3].map(() => atender.ejecutar(tx)),
      confirmar.ejecutar(c.hotel, ordenId, tx),
    ]);
    expect(await eventos(ordenId)).toHaveLength(1);
  });

  it('en desorden, la devolución gana y una aprobación vieja no la deshace', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    const tx = aprobada(referencia, total);
    await atender.ejecutar(tx);
    aprobada(referencia, total, 'anulado', tx);
    await atender.ejecutar(tx);
    aprobada(referencia, total, 'aprobado', tx);
    await atender.ejecutar(tx);
    expect(await ordenes.leer(c.hotel, ordenId)).toMatchObject({ estado: 'anulada' });
    expect(await eventos(ordenId)).toHaveLength(2);
    expect(alertas).toEqual([]);
  });

  it('una referencia que no es de aquí no encuentra nada', async () => {
    const tx = aprobada(`gta-${'0'.repeat(32)}`, (await c.conPago()).total);
    expect(await atender.ejecutar(tx)).toBe('desconocido');
    expect(await pagos.ubicar(`' OR '1'='1`)).toBeNull();
  });

  it('gesthor_app no lista las referencias ni las escribe: solo pregunta por una', async () => {
    const { referencia, ordenId } = await c.conPago();
    for (const consulta of [
      'SELECT * FROM plataforma.referencias_pago',
      'DELETE FROM plataforma.referencias_pago',
      `UPDATE plataforma.referencias_pago SET orden_id = orden_id`,
      'SELECT plataforma.anotar_referencia_pago()',
    ]) {
      await expect(s.app.pool.query(consulta)).rejects.toMatchObject({ code: '42501' });
    }
    expect(await pagos.ubicar(referencia)).toMatchObject({ ordenId });
  });
});
