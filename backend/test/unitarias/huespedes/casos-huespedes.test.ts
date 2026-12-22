import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { armar, codigo, CONTACTO, leido, pedido, recepcion } from './huespedes-en-memoria';

async function hotel(...opciones: Parameters<typeof armar>) {
  const h = armar(...opciones);
  expect(codigo(await h.contacto.definir(recepcion, CONTACTO))).toBe('ok');
  return h;
}
/** Un hotel con Ana registrada. */
async function conAna() {
  const h = await hotel();
  const ana = pedido();
  expect(codigo(await h.registrar.ejecutar(recepcion, ana))).toBe('ok');
  return { h, ana, id: ana.huespedId };
}

describe('registrar un huésped', () => {
  it('guarda el perfil con su autorización y muestra solo el final del documento', async () => {
    const h = await hotel();
    const r = await h.registrar.ejecutar(recepcion, pedido());
    expect(r).toMatchObject({
      ok: true,
      valor: {
        nombres: 'Ana María',
        telefono: '+573001234567',
        documento: { tipo: 'cc', terminaEn: '5678' },
        version: 1,
        autorizacion: { numero: 1, decision: 'otorgada', canal: 'presencial' },
      },
    });
    expect(JSON.stringify([r, h.eventos])).not.toMatch(/1082345678|1\.082|cifrado|indice/);
    expect(JSON.stringify(h.eventos)).not.toMatch(/Ana|3001234567/);
  });

  it('sin contacto, con otro texto o por WhatsApp sin celular, no guarda nada', async () => {
    const sinContacto = armar();
    expect(codigo(await sinContacto.registrar.ejecutar(recepcion, pedido()))).toBe(
      'autorizacion.sin_contacto',
    );
    const h = await hotel();
    const casos = [
      [{ autorizacion: { ...leido(), versionTexto: '2020-01-01' } }, 'autorizacion.version_vieja'],
      [{ autorizacion: leido('presencial', 2) }, 'autorizacion.version_vieja'],
      [{ autorizacion: leido('whatsapp'), telefono: null }, 'autorizacion.falta_telefono'],
      [{ telefono: null, documento: null }, 'huesped.sin_identificar'],
      [{ nombres: '123' }, 'huesped.nombres_invalidos'],
      [{ apellidos: ' ' }, 'huesped.apellidos_invalidos'],
      [{ telefono: '123' }, 'huesped.telefono_invalido'],
      [{ documento: { tipo: 'cc', numero: 'x' } }, 'huesped.documento_invalido'],
    ] as const;
    for (const [cambios, esperado] of casos) {
      expect(codigo(await h.registrar.ejecutar(recepcion, pedido(cambios)))).toBe(esperado);
    }
    expect(h.perfiles.size).toBe(0);
  });

  it('repetir la petición devuelve la misma ficha; con otros datos, avisa', async () => {
    const { h, ana } = await conAna();
    expect(codigo(await h.registrar.ejecutar(recepcion, ana))).toBe('ok');
    expect(h.eventos.filter((e) => e.tipo.endsWith('registrado'))).toHaveLength(1);
    expect(h.decisiones.get(ana.huespedId)).toHaveLength(1);
    const otra = { ...ana, documento: { tipo: 'cc', numero: '999' } as const };
    expect(codigo(await h.registrar.ejecutar(recepcion, otra))).toBe('huesped.id_en_uso');
  });

  it('un documento no se registra dos veces, aunque se escriba distinto; otro tipo sí', async () => {
    const { h } = await conAna();
    const igual = pedido({ documento: { tipo: 'cc', numero: '01082345678' } });
    expect(codigo(await h.registrar.ejecutar(recepcion, igual))).toBe('huesped.documento_en_uso');
    const deOtroTipo = pedido({ documento: { tipo: 'ce', numero: '1082345678' } });
    expect(codigo(await h.registrar.ejecutar(recepcion, deOtroTipo))).toBe('ok');
  });

  it('cerrado no registra; sin llave solo acepta a quien no da documento', async () => {
    const cerrado = await hotel(undefined, false);
    expect(codigo(await cerrado.registrar.ejecutar(recepcion, pedido()))).toBe(
      'huesped.registro_cerrado',
    );
    expect((await cerrado.contacto.consultar(recepcion)).abierta).toBe(false);
    const sinLlave = await hotel(null);
    expect(codigo(await sinLlave.registrar.ejecutar(recepcion, pedido()))).toBe(
      'huesped.cifrado_no_disponible',
    );
    const soloCelular = pedido({ documento: null });
    expect(codigo(await sinLlave.registrar.ejecutar(recepcion, soloCelular))).toBe('ok');
    expect(codigo(await sinLlave.buscar.ejecutar(recepcion, '3001234567'))).toBe(
      'huesped.cifrado_no_disponible',
    );
    expect(codigo(await sinLlave.buscar.ejecutar(recepcion, '+573001234567'))).toBe('ok');
  });
});

describe('buscar', () => {
  it('encuentra por documento o celular exactos, sin decir el tipo', async () => {
    const { h, id } = await conAna();
    for (const texto of ['1.082.345.678', '300 123 4567', '+573001234567']) {
      const r = await h.buscar.ejecutar(recepcion, texto);
      expect(r).toMatchObject({
        ok: true,
        valor: { huespedes: [{ huespedId: id }], hayMas: false },
      });
    }
    expect(await h.buscar.ejecutar(recepcion, '108234567')).toMatchObject({
      valor: { huespedes: [] },
    });
    expect(codigo(await h.buscar.ejecutar(recepcion, 'Ana'))).toBe('huesped.busqueda_invalida');
  });

  it('muestra hasta 10 con el mismo celular y dice que hay más', async () => {
    const h = await hotel();
    for (let i = 0; i < 11; i += 1) {
      await h.registrar.ejecutar(recepcion, pedido({ documento: null }));
    }
    const r = await h.buscar.ejecutar(recepcion, '3001234567');
    expect(r.ok && [r.valor.huespedes.length, r.valor.hayMas]).toEqual([10, true]);
  });
});

describe('corregir', () => {
  it('cambia solo lo que llega y sube la versión; repetirlo no es un choque', async () => {
    const { h, id } = await conAna();
    const cambio = {
      version: 1,
      nombres: 'Ana',
      documento: { tipo: 'cc', numero: '555' } as const,
    };
    for (let i = 0; i < 2; i += 1) {
      expect(await h.editar.ejecutar(recepcion, id, cambio)).toMatchObject({
        ok: true,
        valor: { nombres: 'Ana', apellidos: 'Pérez', version: 2, documento: { terminaEn: '55' } },
      });
    }
    expect(h.eventos.at(-1)?.carga).toEqual({
      huespedId: id,
      version: 2,
      campos: ['nombres', 'documento'],
    });
    expect(codigo(await h.editar.ejecutar(recepcion, id, { version: 1, nombres: 'Eva' }))).toBe(
      'huesped.version_vieja',
    );
  });

  it('no deja a nadie sin documento ni celular, y una ficha ajena no existe', async () => {
    const { h, id } = await conAna();
    expect(codigo(await h.editar.ejecutar(recepcion, id, { version: 1, documento: null }))).toBe(
      'ok',
    );
    expect(codigo(await h.editar.ejecutar(recepcion, id, { version: 2, telefono: null }))).toBe(
      'huesped.sin_identificar',
    );
    expect(codigo(await h.editar.ejecutar(recepcion, randomUUID(), { version: 1 }))).toBe(
      'huesped.no_encontrado',
    );
  });
});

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
    const volver = { decision: 'otorgada', ...leido('whatsapp') } as const;
    expect(await h.autorizacion.ejecutar(recepcion, id, volver)).toMatchObject({
      valor: { telefono: '+573001234567', autorizacion: { numero: 3, decision: 'otorgada' } },
    });
    expect(h.eventos.slice(-2).map((e) => e.tipo)).toEqual([
      'huespedes.autorizacion-revocada',
      'huespedes.autorizacion-otorgada',
    ]);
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
