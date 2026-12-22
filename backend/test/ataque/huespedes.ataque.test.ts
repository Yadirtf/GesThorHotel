import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { consultar, limpio } from './apoyo-habitaciones';
import {
  buscar,
  BUSQUEDAS,
  cedula,
  celular,
  CONTACTO,
  ficha,
  type Ficha,
  fotoHuespedes,
  HUESPEDES,
  idsDe,
  iguales,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  ruta,
  TEXTO,
} from './apoyo-huespedes';
import { como, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Aislamiento y permisos del perfil del huésped (#72): otra empresa, otra sede, otro rol y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
let leidoA: Leido;
let leidoB: Leido;
let ajena: Ficha;

usarIpsDesde(62);
beforeAll(async () => {
  await limpiarHuespedes();
  leidoA = await ponerContacto('hotelA');
  // B va dos contactos adelante: su responsable 3 no existe en A.
  for (let i = 0; i < 3; i += 1) leidoB = await ponerContacto('hotelB');
  ajena = await registrar(await como('dueno', 'hotelB'), leidoB);
});
afterAll(limpiarHuespedes);

const fotos = async () => [await fotoHuespedes('hotelA'), await fotoHuespedes('hotelB')];
const verbos = (id: string): [string, string, unknown][] => [
  ['GET', ruta(id), undefined],
  ['PATCH', ruta(id), { version: 1, nombres: 'Tomada' }],
  ['POST', ruta(id, '/documento/revelar'), undefined],
  ['POST', ruta(id, '/autorizaciones'), { decision: 'revocada', canal: 'telefono' }],
  [
    'POST',
    ruta(id, '/autorizaciones'),
    { decision: 'otorgada', previa: 1, ...leidoA, canal: 'whatsapp' },
  ],
];

describe('huéspedes: otra empresa', () => {
  it('leer, corregir, revelar y autorizar una ficha ajena: el mismo 404 que una inventada', async () => {
    const antes = await fotos();
    for (const quien of ['dueno', 'recepcion'] as const) {
      const llamar = await como(quien);
      const referencias = [];
      for (const v of verbos(randomUUID())) referencias.push(await llamar(...v));
      for (const id of [
        ajena.huespedId,
        ajena.huespedId.toUpperCase(),
        '__proto__',
        '%00',
        '1%27',
      ]) {
        for (const [i, v] of verbos(id).entries()) {
          const r = await llamar(...v);
          limpio(r, 404, `${quien} ${v[0]} ${v[1]}`);
          iguales(r, referencias[i]!, `${quien} ${v[0]} ${v[1]}`);
        }
      }
    }
    expect(await fotos()).toEqual(antes);
  });

  it('buscar el documento o el celular de otro hotel no encuentra nada', async () => {
    const recepcion = await como('recepcion');
    for (const texto of [ajena.documento!.numero, ajena.telefono!, `+57${ajena.telefono}`]) {
      const r = await buscar(recepcion, texto);
      expect([r.estado, r.json]).toEqual([200, { huespedes: [], hayMas: false }]);
      expect(idsDe(await buscar(await como('dueno', 'hotelB'), texto))).toEqual([ajena.huespedId]);
    }
  });

  it('el mismo id y el mismo documento en otro hotel: se crea aquí sin delatar ni tocar lo ajeno', async () => {
    const antes = await fotoHuespedes('hotelB');
    const llamar = await como('dueno');
    await registrar(llamar, leidoA, { huespedId: ajena.huespedId, documento: ajena.documento });
    expect(await fotoHuespedes('hotelB')).toEqual(antes);
    const indices = await Promise.all(
      ['hotelA', 'hotelB'].map(async (h) => {
        const f = (await fotoHuespedes(h as 'hotelA')) as { huespedes: Record<string, unknown>[] };
        return f.huespedes.find((x) => x.id === ajena.huespedId)!.documento_indice;
      }),
    );
    expect(indices[0]).not.toBe(indices[1]);
  });

  it('el contacto del otro hotel no sirve para autorizar ni se ve', async () => {
    const llamar = await como('dueno');
    const r = await llamar('POST', HUESPEDES, ficha(leidoB));
    limpio(r, 409, 'responsable ajeno');
    expect(r.json?.codigo).toBe('autorizacion.version_vieja');
    const mio = await llamar('GET', `${TEXTO}?empresaId=${hotelB.empresaId}`);
    expect((mio.json?.contacto as Leido).responsable).toBe(leidoA.responsable);
    expect(mio.texto).not.toContain('Ataque B');
  });
});

describe('huéspedes: permisos', () => {
  const todas = (): [string, string, unknown][] => [
    ['GET', TEXTO, undefined],
    ['PUT', CONTACTO, { correo: 'intruso@hotel.test', telefono: celular() }],
    ['POST', BUSQUEDAS, { texto: cedula() }],
    ['POST', HUESPEDES, ficha(leidoA)],
    ...verbos(ajena.huespedId),
  ];

  it('sin token, con token falso o en una sede sin rol o ajena: 401 o 403 en todo', async () => {
    const antes = await fotos();
    const token = await tokenDe('recepcion');
    const [cabeza, carga, firma] = token.split('.');
    const falso = [cabeza, carga, [...(firma ?? '')].reverse().join('')].join('.');
    const intentos: [number, Record<string, string>][] = [
      [401, {}],
      [401, { Authorization: `Bearer ${falso}`, 'X-Gesthor-Sede': hotelA.sedeId }],
      [403, { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeSinRol }],
      [403, { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelB.sedeId }],
    ];
    for (const [estado, cabeceras] of intentos) {
      const desde = ipNueva();
      for (const [metodo, r, cuerpo] of todas()) {
        limpio(await pedir(metodo, r, { cuerpo, cabeceras, desde }), estado, `${metodo} ${r}`);
      }
    }
    expect(await fotos()).toEqual(antes);
  });

  it('ama de llaves, mantenimiento y contador: 403 en todo, aunque el token sea de antes', async () => {
    const recepcion = await como('recepcion');
    const ponerRol = (rol: string) =>
      consultar('UPDATE roles_sede SET rol = $1 WHERE miembro_id = $2', [
        rol,
        hotelA.recepcion.miembroId,
      ]);
    const antes = await fotos();
    try {
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador']) {
        await ponerRol(rol);
        for (const v of todas()) limpio(await recepcion(...v), 403, `${rol} ${v[0]} ${v[1]}`);
      }
    } finally {
      await ponerRol('recepcion');
    }
    expect(await fotos()).toEqual(antes);
  });

  it('solo el dueño cambia el contacto', async () => {
    const antes = await fotos();
    for (const quien of ['administrador', 'recepcion'] as const) {
      const r = await (
        await como(quien)
      )('PUT', CONTACTO, {
        correo: 'intruso@hotel.test',
        telefono: celular(),
      });
      limpio(r, 403, quien);
    }
    expect(await fotos()).toEqual(antes);
  });
});
