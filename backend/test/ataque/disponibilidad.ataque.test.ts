import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  dia,
  DISPONIBILIDAD,
  enDias,
  fotoReservas,
  FUGA_RESERVAS,
  libres,
  moverVentas,
  sinFuga,
  tipoCon,
  type TipoSembrado,
  vender,
} from './apoyo-disponibilidad';
import { consultar, estados, FUGA, registroDesde } from './apoyo-habitaciones';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles, SEDES, tokenDe } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Autorización y aislamiento de la disponibilidad (#73): otra empresa, otra sede, sin rol y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
const enCentro = { empresaId: hotelA.empresaId, sedeId: hotelA.sedeId };
const enPlaya = { empresaId: hotelA.empresaId, sedeId: hotelA.sedeSinRol };
const enB = { empresaId: hotelB.empresaId, sedeId: hotelB.sedeId };
const marca = registroDesde().length;
let centro: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let estadias: string[];

usarIpsDesde(45);
beforeAll(async () => {
  await restaurarHoteles();
  centro = await tipoCon(await como('dueno'), 3);
  playa = await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 2);
  // Los mismos ids en otra empresa: si algo cruzara por id y no por empresa, los conteos se mezclarían.
  ajeno = await tipoCon(await como('dueno', 'hotelB'), 3, centro);
  estadias = [
    await vender(enCentro, centro.ids[0]!),
    await vender(enPlaya, playa.ids[0]!),
    await vender(enB, ajeno.ids[1]!),
    await vender(enB, ajeno.ids[2]!),
  ];
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('disponibilidad: sesión, rol y sede', () => {
  it('sin token, falsificado, sin firma o en la consulta: 401', async () => {
    const token = await tokenDe('dueno');
    const [cabeza, cuerpo, firma] = token.split('.');
    const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${cuerpo}.`;
    const otroCuerpo = `${cabeza}.${Buffer.from('{"sub":"x"}').toString('base64url')}.${firma}`;
    for (const falso of [null, '', `${token.slice(0, -4)}AAAA`, sinFirma, otroCuerpo]) {
      const cabeceras: Record<string, string> = {
        ...deLaApp(),
        'X-Gesthor-Sede': hotelA.sedeId,
        ...(falso === null ? {} : { Authorization: `Bearer ${falso}` }),
      };
      const desde = ipNueva();
      for (const ruta of [enDias(), `${enDias()}&access_token=${token}`, DISPONIBILIDAD]) {
        sinFuga(await pedir('GET', ruta, { cabeceras, desde }), 401, String(falso));
      }
    }
  });

  it('otra sede, sede de otra empresa o inventada: 403 sin datos', async () => {
    for (const llamar of [
      await como('recepcion', 'hotelA', hotelA.sedeSinRol),
      await como('administrador', 'hotelA', hotelA.sedeSinRol),
      await como('recepcion', 'hotelA', hotelB.sedeId),
      await como('dueno', 'hotelA', hotelB.sedeId),
      await como('dueno', 'hotelB', hotelA.sedeId),
      await como('dueno', 'hotelA', '11111111-1111-4111-8111-111111111111'),
    ]) {
      const r = await llamar('GET', enDias());
      sinFuga(r, 403, 'sede ajena');
      expect(r.json?.tipos).toBeUndefined();
    }
  });

  it('ama de llaves, mantenimiento y contador: 403 en consultar, sin volver a entrar', async () => {
    const llamar = await como('recepcion');
    const rol = (nuevo: string) =>
      consultar('UPDATE roles_sede SET rol = $1 WHERE miembro_id = $2', [
        nuevo,
        hotelA.recepcion.miembroId,
      ]);
    try {
      for (const nuevo of ['ama-de-llaves', 'mantenimiento', 'contador']) {
        await rol(nuevo);
        sinFuga(await llamar('GET', enDias()), 403, nuevo);
      }
    } finally {
      await rol('recepcion');
    }
    sinFuga(await llamar('GET', enDias()), 200, 'recepcion');
  });

  it('una sede inactiva no da disponibilidad ni al dueño', async () => {
    const enLaSede = await como('dueno', 'hotelA', hotelA.sedeSinRol);
    const dueno = await como('dueno');
    const apagar = () => dueno('POST', `${SEDES}/${hotelA.sedeSinRol}/desactivar`);
    // Con noches vendidas desde hoy no se apaga (#80); cuando ya pasaron, sí.
    const vendida = await apagar();
    sinFuga(vendida, 409, 'con noches vendidas');
    expect(vendida.json?.codigo).toBe('sede.con_reservas');
    sinFuga(await enLaSede('GET', enDias()), 200, 'sigue activa');
    try {
      await moverVentas(hotelA.sedeSinRol, -3, 0);
      expect((await apagar()).estado).toBe(204);
      sinFuga(await enLaSede('GET', enDias()), 403, 'inactiva');
      expect((await dueno('POST', `${SEDES}/${hotelA.sedeSinRol}/reactivar`)).estado).toBe(204);
    } finally {
      await moverVentas(hotelA.sedeSinRol, 10, 12);
    }
    sinFuga(await enLaSede('GET', enDias()), 200, 'reactivada');
  });
});

const NOCHES = { entrada: dia(10), salida: dia(12) };
const SIN_TIPOS = { hoy: dia(0), ...NOCHES, estanciaMinima: null, planes: [], otrasFechas: [] };

describe('disponibilidad: cada sede cuenta solo lo suyo', () => {
  it('los conteos no se mueven con tipos, habitaciones ni estadías de otra sede o empresa', async () => {
    for (const [llamar, propio, cuantas, otros] of [
      [await como('recepcion'), centro, 2, [playa, ajeno]],
      [await como('dueno'), centro, 2, [playa, ajeno]],
      [await como('dueno', 'hotelA', hotelA.sedeSinRol), playa, 1, [centro, ajeno]],
      [await como('recepcion', 'hotelB'), ajeno, 1, [centro, playa]],
    ] as const) {
      const r = await llamar('GET', enDias());
      sinFuga(r, 200, propio.nombre);
      // Igualdad exacta: ni un campo de más (habitaciones, fechas, sede o empresa).
      const { tipoId, nombre } = propio;
      const sinPrecio = { problema: 'sin-precio', total: null, tramos: [], planes: [] };
      expect(r.json).toEqual({
        ...SIN_TIPOS,
        tipos: [{ tipoId, nombre, capacidad: 2, libres: cuantas, ...sinPrecio }],
      });
      expect(r.cabeceras['cache-control']).toBe('no-store');
      for (const otro of otros) expect(r.texto).not.toContain(otro.nombre);
      for (const id of [...propio.ids, ...estadias]) expect(r.texto).not.toContain(id);
    }
  });

  it('una sede sin inventario responde vacío, no lo de las demás', async () => {
    const r = await (await como('dueno', 'hotelB', hotelB.sedeSinRol))('GET', enDias());
    sinFuga(r, 200, 'vacía');
    expect(r.json).toEqual({ ...SIN_TIPOS, tipos: [] });
  });

  it('tocar el borde de las noches: ni la de salida ni la anterior cuentan como ocupadas', async () => {
    const llamar = await como('recepcion');
    for (const [desde, hasta, quedan] of [
      [8, 10, 3],
      [12, 14, 3],
      [9, 11, 2],
      [11, 12, 2],
      [-1, 365, 2],
    ] as const) {
      const r = await llamar('GET', enDias(desde, hasta));
      expect(libres(r), `${dia(desde)} a ${dia(hasta)}`).toEqual({ [centro.tipoId]: quedan });
    }
  });
});

describe('disponibilidad: sin escritura y bajo ráfaga', () => {
  it('solo POST /reservas escribe, y con otro cuerpo no: 404 o 400 y nada cambia', async () => {
    const antes = await fotoReservas();
    const llamar = await como('dueno');
    const cuerpo = { habitacionId: centro.ids[1], entrada: dia(20), salida: dia(21) };
    const rutas = [
      `reservas/${estadias[0]}`,
      'estadias',
      'ocupar',
      'disponibilidad/ocupar',
      'reservas/estadias',
    ];
    const urls = [
      enDias(),
      DISPONIBILIDAD,
      `${DISPONIBILIDAD}/${estadias[0]}`,
      ...rutas.map((ruta) => `/api/v1/${ruta}`),
    ];
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      for (const url of urls) sinFuga(await llamar(metodo, url, cuerpo), 404, `${metodo} ${url}`);
    }
    for (const metodo of ['PUT', 'PATCH', 'DELETE'])
      sinFuga(await llamar(metodo, '/api/v1/reservas', cuerpo), 404, `${metodo} reservas`);
    sinFuga(await llamar('POST', '/api/v1/reservas', cuerpo), 400, 'sin lo que pide la reserva');
    const cabeza = await llamar('HEAD', enDias());
    expect([cabeza.estado, cabeza.texto]).toEqual([200, '']);
    expect(await fotoReservas()).toEqual(antes);
  });

  it('cien consultas a la vez de varias personas: todas iguales; de una sola, el límite responde 429', async () => {
    const varios = (await recepcionistas(5)).map(({ llamar }) => llamar);
    const rs = await Promise.all(
      Array.from({ length: 100 }, (_, i) => varios[i % 5]!('GET', enDias(-1, 365))),
    );
    expect([estados(rs), new Set(rs.map((r) => r.texto)).size]).toEqual([{ 200: 100 }, 1]);
    usarIpsDesde(512); // Una IP que no usa nadie más: queda bloqueada un minuto.
    const uno = await como('recepcion');
    const abuso = await Promise.all(Array.from({ length: 200 }, () => uno('GET', enDias())));
    expect(estados(abuso)[200]).toBeLessThanOrEqual(60);
    expect(abuso.map((r) => r.texto).join()).not.toMatch(FUGA);
  });

  it('nada de lo anterior dejó un 500 ni algo interno en el registro', () => {
    const registro = registroDesde(marca);
    for (const fuga of [FUGA, FUGA_RESERVAS, /"level":(50|60)/]) expect(registro).not.toMatch(fuga);
  });
});
