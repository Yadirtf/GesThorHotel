import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { codigo } from './apoyo-invitaciones';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import {
  cuerpoDe,
  fotoTarifas,
  precios,
  sembrarTarifa,
  sinFuga,
  type TarifaSembrada,
  TARIFAS,
  temporada,
  TEMPORADAS,
} from './apoyo-tarifas';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Aislamiento y autorización de tarifas y temporadas (#71): otra empresa, otra sede, sin rol y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
let centro: TarifaSembrada;
let playa: TarifaSembrada;
let ajena: TarifaSembrada;

usarIpsDesde(205);
beforeAll(async () => {
  await restaurarHoteles();
  centro = await sembrarTarifa(await como('dueno'));
  playa = await sembrarTarifa(await como('dueno', 'hotelA', hotelA.sedeSinRol));
  ajena = await sembrarTarifa(await como('dueno', 'hotelB'));
});
afterAll(restaurarHoteles);

const fotos = async () => [
  await fotoTarifas(hotelA.empresaId),
  await fotoTarifas(hotelB.empresaId),
];
const inventada = (): TarifaSembrada => ({ tipoId: randomUUID(), temporadaId: randomUUID() });

const verbos = (temporadaId: string): [string, string, unknown?][] => [
  ['PATCH', `${TEMPORADAS}/${temporadaId}`, { nombre: 'Tomada' }],
  ['PATCH', `${TEMPORADAS}/${temporadaId}`, {}],
  ['PATCH', `${TEMPORADAS}/${temporadaId}`, { precios: precios(centro.tipoId, null) }],
  ['DELETE', `${TEMPORADAS}/${temporadaId}`],
];

describe('tarifas: ids ajenos', () => {
  it('temporada de otra empresa, de otra sede, inventada o no-uuid: el mismo 404', async () => {
    const antes = await fotos();
    for (const quien of ['dueno', 'administrador'] as const) {
      const llamar = await como(quien);
      const referencia = await llamar(...verbos(randomUUID())[0]!);
      const ids = [
        playa.temporadaId,
        ajena.temporadaId,
        ajena.temporadaId.toUpperCase(),
        encodeURIComponent("' OR 1=1--"),
        '%00',
        '__proto__',
        `${centro.temporadaId}%20`,
      ];
      for (const [metodo, ruta, cuerpo] of ids.flatMap(verbos)) {
        const r = await llamar(metodo, ruta, cuerpo);
        sinFuga(r, 404, `${quien} ${metodo} ${ruta}`);
        expect(cuerpoDe(r)).toEqual(cuerpoDe(referencia));
      }
    }
    expect(await fotos()).toEqual(antes);
  });

  it('tipo de otra empresa o de otra sede en el cuerpo: igual que uno inventado', async () => {
    const antes = await fotos();
    const llamar = await como('administrador');
    const mia = `${TEMPORADAS}/${centro.temporadaId}`;
    const fechas = { desde: '2029-01-01', hasta: '2029-01-02' };
    const grupos = [];
    for (const { tipoId } of [inventada(), playa, ajena]) {
      const mezcla = [...precios(centro.tipoId, '199000'), ...precios(tipoId)];
      const rs = [
        await llamar('PATCH', TARIFAS, { precios: precios(tipoId) }),
        await llamar('PATCH', TARIFAS, { precios: mezcla }),
        await llamar('POST', TEMPORADAS, temporada(tipoId, fechas)),
        await llamar('POST', TEMPORADAS, temporada(tipoId, { ...fechas, precios: mezcla })),
        await llamar('PATCH', mia, { precios: precios(tipoId) }),
        await llamar('PATCH', mia, { nombre: 'A medias', precios: mezcla }),
      ];
      for (const r of rs) {
        sinFuga(r, 400, 'tipo ajeno');
        expect(codigo(r)).toBe('tarifa.tipo_invalido');
      }
      const quitar = await llamar('PATCH', mia, { precios: precios(tipoId, null) });
      sinFuga(quitar, 200, 'quitar un precio que no hay');
      grupos.push([...rs, quitar].map(cuerpoDe));
    }
    expect(grupos[1]).toEqual(grupos[0]);
    expect(grupos[2]).toEqual(grupos[0]);
    expect(await fotos()).toEqual(antes);
  });

  it('crear con el id de una temporada de otra empresa funciona; de otra sede, 409 mudo', async () => {
    const deB = await fotoTarifas(hotelB.empresaId);
    const llamar = await como('administrador');
    const fechas = { desde: '2030-01-01', hasta: '2030-01-02' };
    const conId = (temporadaId: string) => temporada(centro.tipoId, { ...fechas, temporadaId });
    sinFuga(await llamar('POST', TEMPORADAS, conId(ajena.temporadaId)), 201, 'id de otra empresa');
    const r = await llamar('DELETE', `${TEMPORADAS}/${ajena.temporadaId}`);
    sinFuga(r, 204, 'borra solo la propia');
    expect(await fotoTarifas(hotelB.empresaId)).toEqual(deB);
    const antes = await fotos();
    const otraSede = await llamar('POST', TEMPORADAS, conId(playa.temporadaId));
    sinFuga(otraSede, 409, 'id de otra sede');
    expect(codigo(otraSede)).toBe('temporada.id_en_uso');
    expect(otraSede.texto).not.toContain('Fin de año');
    expect(await fotos()).toEqual(antes);
  });

  it('cada sede ve solo lo suyo y sus fechas no chocan con las de otra', async () => {
    const enPlaya = await como('dueno', 'hotelA', hotelA.sedeSinRol);
    const desdeCentro = await (await como('dueno'))('GET', TARIFAS);
    const desdePlaya = await enPlaya('GET', `${TARIFAS}?sedeId=${hotelA.sedeId}`);
    expect(desdeCentro.cabeceras['cache-control']).toBe('no-store');
    for (const [r, propia, otras] of [
      [desdeCentro, centro, [playa, ajena]],
      [desdePlaya, playa, [centro, ajena]],
    ] as const) {
      sinFuga(r, 200, 'lista');
      for (const id of Object.values(propia)) expect(r.texto).toContain(id);
      for (const id of otras.flatMap((o) => Object.values(o))) expect(r.texto).not.toContain(id);
    }
  });
});

describe('tarifas: rol, sesión y cabecera de sede', () => {
  const rutas = (): [string, string, unknown?][] => [
    ['GET', TARIFAS],
    ['PATCH', TARIFAS, { precios: precios(centro.tipoId, '1000') }],
    ['POST', TEMPORADAS, temporada(centro.tipoId, { desde: '2031-01-01', hasta: '2031-01-02' })],
    ...verbos(centro.temporadaId),
  ];

  it('sin permiso en la sede: 403 en todo; sin token o falso: 401', async () => {
    const antes = await fotos();
    const token = await tokenDe('dueno');
    const [cabeza, , firma] = token.split('.');
    const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${token.split('.')[1]}.`;
    const otroCuerpo = `${cabeza}.${Buffer.from('{"sub":"x"}').toString('base64url')}.${firma}`;
    const prohibidos = [
      await como('recepcion'),
      await como('administrador', 'hotelA', hotelA.sedeSinRol),
      await como('dueno', 'hotelA', hotelB.sedeId),
      await como('administrador', 'hotelB', hotelA.sedeId),
    ];
    for (const [metodo, ruta, cuerpo] of rutas()) {
      for (const llamar of prohibidos) {
        sinFuga(await llamar(metodo, ruta, cuerpo), 403, `${metodo} ${ruta}`);
      }
      for (const falso of [null, `${token.slice(0, -4)}AAAA`, sinFirma, otroCuerpo]) {
        const cabeceras: Record<string, string> = {
          ...deLaApp(),
          'X-Gesthor-Sede': hotelA.sedeId,
          ...(falso ? { Authorization: `Bearer ${falso}` } : {}),
        };
        const r = await pedir(metodo, ruta, { cuerpo, cabeceras, desde: ipNueva() });
        sinFuga(r, 401, `${metodo} ${ruta}`);
      }
    }
    expect(await fotos()).toEqual(antes);
  });

  // Quien entra a varias sedes y no elige recibe 409 sede.elegir.
  it('cabecera de sede vacía, rota, doble o ausente: 4xx y nada cambia', async () => {
    const antes = await fotos();
    const Authorization = `Bearer ${await tokenDe('dueno')}`;
    const { sedeId, sedeSinRol } = hotelA;
    for (const sede of [null, '', 'x', `${sedeId},${sedeSinRol}`, "' OR 1=1--", '{}']) {
      const cabeceras = { Authorization, ...(sede === null ? {} : { 'X-Gesthor-Sede': sede }) };
      for (const [metodo, ruta, cuerpo] of rutas().filter(([m]) => m !== 'GET')) {
        const r = await pedir(metodo, ruta, { cuerpo, cabeceras, desde: ipNueva() });
        expect([400, 403, 409], `${sede} ${metodo} → ${r.texto}`).toContain(r.estado);
      }
    }
    expect(await fotos()).toEqual(antes);
  });
});
