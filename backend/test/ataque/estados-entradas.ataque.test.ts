import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  cambiosDe,
  dejar,
  FUGA_ESTADOS,
  fotoEstados,
  marcar,
  personalCon,
  rutaEstado,
  sinRastro,
  TABLERO,
} from './apoyo-estados';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Cuerpos y rutas torcidos, y la caché del tablero (#81): ETag, 304 y Cache-Control. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let tipo: TipoSembrado;
let ama: Empleado;

usarIpsDesde(72);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await tipoCon(await como('administrador'), 2);
});
beforeEach(async () => {
  ama = await personalCon('ama-de-llaves');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const crudo = (texto: string, tipoContenido = 'application/json') =>
  pedir('PUT', rutaEstado(tipo.ids[0]!), {
    crudo: texto,
    cabeceras: {
      Authorization: `Bearer ${ama.token}`,
      'X-Gesthor-Sede': hotelA.sedeId,
      'Content-Type': tipoContenido,
    },
    desde: ipNueva(),
  });
const rechazado = (r: Respuesta, muestra: string) => {
  expect(r.estado, `${muestra} → ${r.texto}`).toBeGreaterThanOrEqual(400);
  sinRastro(r, r.estado < 500 ? r.estado : 400, muestra);
};

describe('cuerpos hostiles', () => {
  it('mal formados, de otro tipo o con campos de más: 4xx y no cambia nada', async () => {
    const antes = await fotoEstados();
    const bien = { estado: 'limpia', estadoVisto: 'sucia' };
    for (const cuerpo of [
      '',
      '{"estado":',
      'null',
      '[]',
      '"limpia"',
      JSON.stringify([bien]),
      JSON.stringify({ estado: 'limpia' }),
      JSON.stringify({ ...bien, estadoVisto: null }),
      JSON.stringify({ ...bien, estado: ['limpia'] }),
      JSON.stringify({ ...bien, estado: { $ne: '' } }),
      ...[
        'LIMPIA',
        'limpia ',
        'limpia\u0000',
        'lımpia',
        '',
        'constructor',
        "limpia'; DROP TABLE x",
      ].map((estado) => JSON.stringify({ ...bien, estado })),
      ...['empresaId', 'sedeId', 'habitacionId', 'numero', 'permisos', 'usuarioId'].map((campo) =>
        JSON.stringify({ ...bien, [campo]: hotelB.sedeId }),
      ),
      '{"estado":"limpia","estadoVisto":"sucia","__proto__":{"estado":"inspeccionada"}}',
      '{"constructor":{"prototype":{"estado":"limpia"}},"estadoVisto":"sucia"}',
      JSON.stringify({ ...bien, relleno: 'x'.repeat(300_000) }),
      `${'['.repeat(20_000)}${']'.repeat(20_000)}`,
    ])
      rechazado(await crudo(cuerpo), cuerpo.slice(0, 80));
    for (const t of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'])
      rechazado(await crudo(JSON.stringify(bien), t), t);
    expect(await fotoEstados()).toEqual(antes);
  });

  it('el estado visto no salta el permiso ni devuelve lo guardado', async () => {
    const r = await marcar(ama.llamar, tipo.ids[1]!, 'inspeccionada', 'limpia');
    sinRastro(r, 409, 'visto falso');
    expect(r.texto).not.toMatch(/sucia|limpia/);
    expect(await cambiosDe(tipo.ids[1]!)).toEqual([]);
  });
});

describe('rutas torcidas', () => {
  it('un id que no es uuid, codificado, larguísimo o con otro método: 4xx', async () => {
    const cuerpo = { estado: 'limpia', estadoVisto: 'sucia' };
    for (const id of [
      'x',
      'estados',
      `${tipo.ids[0]}%00`,
      `${tipo.ids[0]}'--`,
      `{${tipo.ids[0]}}`,
      '%F0%9F%92%A9',
      '%E0%A4%A',
      '..%2f..%2fequipo',
      '0'.repeat(5000),
    ]) {
      const r = await ama.llamar('PUT', rutaEstado(id), cuerpo);
      rechazado(r, id.slice(0, 60));
    }
    for (const metodo of ['POST', 'PATCH', 'DELETE', 'GET'])
      sinRastro(await ama.llamar(metodo, rutaEstado(tipo.ids[0]!)), 404, metodo);
    for (const metodo of ['POST', 'PUT'])
      sinRastro(await ama.llamar(metodo, TABLERO, cuerpo), 404, `${metodo} tablero`);
    for (const metodo of ['PATCH', 'DELETE'])
      rechazado(await ama.llamar(metodo, TABLERO, cuerpo), `${metodo} tablero`);
  });

  it('el id en mayúsculas es la misma habitación, también en la bitácora', async () => {
    const [id] = (await tipoCon(await como('administrador'), 1)).ids as [string];
    await dejar(ama.llamar, id.toUpperCase(), 'limpia');
    await dejar(ama.llamar, id, 'limpia');
    expect(await cambiosDe(id)).toHaveLength(1);
  });
});

describe('caché del tablero', () => {
  const ver = (token: string, sede: string, etag?: string) =>
    pedir('GET', TABLERO, {
      cabeceras: {
        ...deLaApp(),
        Authorization: `Bearer ${token}`,
        'X-Gesthor-Sede': sede,
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
      desde: ipNueva(),
    });

  it('la marca de una sede no da 304 en otra, ni en otra empresa, ni a quien no puede verlo', async () => {
    const [playa, ajeno] = [
      await personalCon('ama-de-llaves', 'hotelA', hotelA.sedeSinRol),
      await personalCon('ama-de-llaves', 'hotelB'),
    ];
    await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 2);
    await tipoCon(await como('dueno', 'hotelB'), 2, tipo);
    const mia = await ver(ama.token, hotelA.sedeId);
    sinRastro(mia, 200, 'mía');
    const etag = String(mia.cabeceras.etag);
    const repetida = await ver(ama.token, hotelA.sedeId, etag);
    expect([repetida.estado, repetida.texto]).toEqual([304, '']);
    // Mismos ids en el hotel B: cambian los números, y con ellos la marca.
    expect((await ver(ajeno.token, hotelB.sedeId, etag)).estado).toBe(200);
    expect((await ver(playa.token, hotelA.sedeSinRol, etag)).estado).toBe(200);
    for (const valor of [etag, '*']) {
      sinRastro(await ver(ajeno.token, hotelA.sedeId, valor), 403, 'empresa ajena');
      sinRastro(await ver(ama.token, hotelA.sedeSinRol, valor), 403, 'sede sin rol');
      sinRastro(await ver('x.y.z', hotelA.sedeId, valor), 401, 'sin sesión');
    }
    await consultar(`UPDATE roles_sede SET rol = 'contador' WHERE miembro_id = $1`, [
      ama.miembroId,
    ]);
    sinRastro(await ver(ama.token, hotelA.sedeId, etag), 403, 'ahora es contador');
  });

  it('nada intermedio la guarda: private y no-cache, también en el 304; los errores no traen marca', async () => {
    const r = await ver(ama.token, hotelA.sedeId);
    const igual = await ver(ama.token, hotelA.sedeId, String(r.cabeceras.etag));
    for (const x of [r, igual]) {
      expect(x.cabeceras['cache-control']).toBe('private, no-cache');
      expect(x.cabeceras['set-cookie']).toBeUndefined();
      expect(x.cabeceras['x-powered-by']).toBeUndefined();
    }
    const raras = ['"', 'W/', '*, *', '\t', "' OR 1=1", 'x'.repeat(8000)];
    for (const etag of raras)
      expect([200, 304], etag).toContain((await ver(ama.token, hotelA.sedeId, etag)).estado);
  });

  it('un cambio cambia la marca y deshacerlo devuelve la misma: no lleva horas ni nombres', async () => {
    const antes = await ver(ama.token, hotelA.sedeId);
    await dejar(ama.llamar, tipo.ids[1]!, 'limpia');
    const cambiado = await ver(ama.token, hotelA.sedeId, String(antes.cabeceras.etag));
    sinRastro(cambiado, 200, 'cambiado');
    await dejar(ama.llamar, tipo.ids[1]!, 'sucia', 'limpia');
    expect((await ver(ama.token, hotelA.sedeId, String(antes.cabeceras.etag))).estado).toBe(304);
    expect(registroDesde(marca)).not.toMatch(FUGA_ESTADOS);
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});
