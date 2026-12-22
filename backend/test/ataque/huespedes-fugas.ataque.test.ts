import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { limpio, registroDesde } from './apoyo-habitaciones';
import {
  buscar,
  BUSQUEDAS,
  cedula,
  CONTACTO,
  eventosDeFicha,
  ficha,
  type Ficha,
  fotoHuespedes,
  HUESPEDES,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  ruta,
  TEXTO,
} from './apoyo-huespedes';
import { conRegistroCerrado } from './apoyo-huespedes-cerrado';
import type { Llamar } from './apoyo-invitaciones';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Por dónde se puede escapar un dato personal (#72): caché, eventos, registros, errores y la base. */
let leido: Leido;
let llamar: Llamar;
let f: Ficha;

usarIpsDesde(145);
beforeAll(async () => {
  await limpiarHuespedes();
  leido = await ponerContacto('hotelA');
  llamar = await como('recepcion');
  f = await registrar(llamar, leido, { documento: { tipo: 'pasaporte', numero: `XQ${cedula()}` } });
});
afterAll(limpiarHuespedes);

const secretos = () => [f.documento!.numero, f.telefono!, f.nombres, f.apellidos!];

describe('huéspedes: fugas', () => {
  it('ninguna respuesta con datos personales queda en caché, y solo revelar trae el número', async () => {
    const { numero } = f.documento!;
    const rs: [string, Respuesta][] = [
      ['ficha', await llamar('GET', ruta(f.huespedId))],
      ['buscar', await buscar(llamar, numero)],
      ['repetir', await llamar('POST', HUESPEDES, f)],
      ['corregir', await llamar('PATCH', ruta(f.huespedId), { version: 1 })],
      ['texto', await llamar('GET', TEXTO)],
      [
        'autorizar',
        await llamar('POST', ruta(f.huespedId, '/autorizaciones'), {
          decision: 'otorgada',
          previa: 1,
          ...leido,
        }),
      ],
      ['revelar', await llamar('POST', ruta(f.huespedId, '/documento/revelar'))],
    ];
    for (const [nombre, r] of rs) {
      expect(r.estado, nombre).toBeLessThan(300);
      expect(r.cabeceras['cache-control'], nombre).toMatch(/no-store/);
      expect(r.texto.includes(numero), nombre).toBe(nombre === 'revelar');
      expect(r.texto, nombre).not.toMatch(/cifrado|indice|llave/i);
    }
    // En los resultados, del celular va solo el final.
    expect(rs[1]![1].texto).not.toContain(f.telefono);
  });

  it('los eventos no llevan datos personales y la base no guarda el número', async () => {
    await llamar('PATCH', ruta(f.huespedId), { version: 1, nombres: 'Corregida Sintética' });
    const eventos = await eventosDeFicha(f.huespedId);
    expect(eventos.length).toBeGreaterThanOrEqual(3);
    for (const { tipo, todo } of eventos) {
      for (const dato of [...secretos(), 'Corregida', f.documento!.numero.slice(-4)])
        expect(todo.replace(/"[^"]*(_en|En|id|Id)": ?"[^"]*"/g, ''), tipo).not.toContain(dato);
    }
    const base = JSON.stringify(await fotoHuespedes('hotelA'));
    const { numero } = f.documento!;
    expect(base).not.toContain(numero);
    expect(base).not.toContain(Buffer.from(numero).toString('hex'));
  });

  it('los errores y el registro de la API no repiten documento, celular ni nombre', async () => {
    const marca = registroDesde().length;
    const numero = f.documento!.numero;
    const errores = [
      await llamar('POST', HUESPEDES, ficha(leido, { documento: f.documento })),
      await llamar('POST', HUESPEDES, { ...f, nombres: 'Otra' }),
      await llamar('PATCH', ruta(f.huespedId), { version: 9, documento: { tipo: 'cc', numero } }),
      await llamar('PATCH', ruta(f.huespedId), { version: 1, [numero]: f.telefono }),
      await llamar('POST', BUSQUEDAS, { texto: `${numero}-${numero}-${numero}` }),
      await llamar('GET', `${HUESPEDES}?texto=${numero}`),
      await llamar('GET', `${BUSQUEDAS}?texto=${numero}`),
    ];
    for (const r of errores) {
      expect([400, 404, 405, 409]).toContain(r.estado);
      for (const dato of secretos()) expect(r.texto).not.toContain(dato);
    }
    const registro = registroDesde(marca);
    for (const dato of secretos()) expect(registro).not.toContain(dato);
  });
});

describe('huéspedes: registro cerrado', () => {
  it('HUESPEDES_ABIERTO=no o ausente: nadie registra, sin llave se dice, y nada se guarda', async () => {
    const antes = await fotoHuespedes('hotelA');
    for (const variables of [{ HUESPEDES_ABIERTO: 'no' }, {}]) {
      await conRegistroCerrado(variables as Record<string, string>, async (cerrada) => {
        for (const cuerpo of [ficha(leido), ficha(leido, { documento: null }), f]) {
          const r = await cerrada('POST', HUESPEDES, cuerpo);
          limpio(r, 503, 'registrar cerrado');
          expect(r.json?.codigo).toBe('huesped.registro_cerrado');
        }
        expect((await cerrada('GET', TEXTO)).json?.abierta).toBe(false);
        const cambio = { version: 2, documento: { tipo: 'cc', numero: cedula() } };
        for (const r of [
          await buscar(cerrada, cedula()),
          await cerrada('POST', ruta(f.huespedId, '/documento/revelar')),
          await cerrada('PATCH', ruta(f.huespedId), cambio),
        ]) {
          limpio(r, 503, 'sin llave');
          expect(r.json?.codigo).toBe('huesped.cifrado_no_disponible');
        }
        limpio(
          await cerrada('PUT', CONTACTO, { correo: 'x@y.co', telefono: '1' }),
          403,
          'contacto',
        );
      });
    }
    expect(await fotoHuespedes('hotelA')).toEqual(antes);
  }, 60_000);
});
