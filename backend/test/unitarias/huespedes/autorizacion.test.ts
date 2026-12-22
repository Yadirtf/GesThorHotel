import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CambiarAutorizacion } from '../../../src/modulos/huespedes/aplicacion/cambiar-autorizacion';
import { codigo, conAna, CONTACTO, hotel, leido, pedido, recepcion } from './hotel-con-ana';

describe('autorización y documento completo', () => {
  it('al retirarla se bloquea: sin celular, sin cambios y sin ver el número; puede volver a darla', async () => {
    const { h, id } = await conAna();
    const retirar = { decision: 'revocada', canal: 'telefono' } as const;
    for (let i = 0; i < 2; i += 1) {
      expect(await h.autorizacion.ejecutar(recepcion, id, retirar)).toMatchObject({
        ok: true,
        valor: { telefono: null, autorizacion: { numero: 2, decision: 'revocada' } },
      });
    }
    const bloqueada = 'huesped.sin_autorizacion';
    expect(codigo(await h.editar.ejecutar(recepcion, id, { version: 1, nombres: 'Eva' }))).toBe(
      bloqueada,
    );
    expect(codigo(await h.revelar.ejecutar(recepcion, id))).toBe(bloqueada);
    const volver = { decision: 'otorgada', previa: 2, ...leido('whatsapp') } as const;
    // Un sí que se envió antes de retirarse y llegó tarde no la desbloquea.
    const tarde = { ...volver, previa: 1 };
    expect(codigo(await h.autorizacion.ejecutar(recepcion, id, tarde))).toBe(
      'autorizacion.cambio_reciente',
    );
    expect(await h.autorizacion.ejecutar(recepcion, id, volver)).toMatchObject({
      valor: { telefono: '+573001234567', autorizacion: { numero: 3, decision: 'otorgada' } },
    });
    expect(codigo(await h.autorizacion.ejecutar(recepcion, id, volver))).toBe('ok');
    expect(h.eventos.slice(-2).map((e) => e.tipo)).toEqual([
      'huespedes.autorizacion-revocada',
      'huespedes.autorizacion-otorgada',
    ]);
  });

  it('con el registro cerrado se puede retirar, pero no volver a autorizar', async () => {
    const { h, id } = await conAna();
    const cerrada = new CambiarAutorizacion(
      h.repositorio,
      null,
      { ahora: () => new Date() },
      false,
    );
    const retirar = { decision: 'revocada', canal: 'presencial' } as const;
    expect(codigo(await cerrada.ejecutar(recepcion, id, retirar))).toBe('ok');
    const volver = { decision: 'otorgada', previa: 2, ...leido() } as const;
    expect(codigo(await cerrada.ejecutar(recepcion, id, volver))).toBe('huesped.registro_cerrado');
  });

  it('ver el número completo deja constancia, sin el número', async () => {
    const { h, id } = await conAna();
    expect(await h.revelar.ejecutar(recepcion, id)).toEqual({
      ok: true,
      valor: { tipo: 'cc', numero: '1082345678' },
    });
    expect(h.eventos.at(-1)).toMatchObject({
      tipo: 'huespedes.documento-revelado',
      carga: { huespedId: id },
    });
    const sinDocumento = pedido({ documento: null });
    await h.registrar.ejecutar(recepcion, sinDocumento);
    expect(codigo(await h.revelar.ejecutar(recepcion, sinDocumento.huespedId))).toBe(
      'huesped.sin_documento',
    );
    expect(codigo(await h.revelar.ejecutar(recepcion, randomUUID()))).toBe('huesped.no_encontrado');
  });

  it('cambiar el contacto pide leer el texto nuevo; repetir el mismo no', async () => {
    const h = await hotel();
    await h.contacto.definir(recepcion, CONTACTO);
    expect((await h.contacto.consultar(recepcion)).responsable?.numero).toBe(1);
    await h.contacto.definir(recepcion, { ...CONTACTO, correo: 'otro@hotel.com' });
    expect((await h.contacto.consultar(recepcion)).texto).toContain('otro@hotel.com');
    expect(codigo(await h.registrar.ejecutar(recepcion, pedido()))).toBe(
      'autorizacion.version_vieja',
    );
    const conNuevo = pedido({ autorizacion: leido('presencial', 2) });
    expect(codigo(await h.registrar.ejecutar(recepcion, conNuevo))).toBe('ok');
  });
});
