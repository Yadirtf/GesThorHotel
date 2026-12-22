import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { armar, codigo, conAna, hotel, leido, pedido, recepcion } from './hotel-con-ana';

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
    const otroCanal = { ...ana, autorizacion: leido('telefono') };
    for (const distinta of [otra, otroCanal]) {
      expect(codigo(await h.registrar.ejecutar(recepcion, distinta))).toBe('huesped.id_en_uso');
    }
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

  it('con una versión que no es la suya no dice si el número escrito es el guardado', async () => {
    const { h, ana, id } = await conAna();
    for (const documento of [ana.documento, { tipo: 'cc', numero: '555' } as const]) {
      const r = await h.editar.ejecutar(recepcion, id, { version: 2_147_483_647, documento });
      expect(codigo(r)).toBe('huesped.version_vieja');
    }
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
