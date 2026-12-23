import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Sesion } from './apoyo-dispositivos';
import { limpio, registroDesde } from './apoyo-habitaciones';
import {
  BORRADOR,
  dejarBorrador,
  enviar,
  FUGA_OFERTA,
  fotoOfertas,
  guardar,
  operador,
  plan,
  PUBLICACIONES,
  publicar,
  quitarOperadores,
  revisionActual,
} from './apoyo-oferta';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos deformes o enormes y revisiones imposibles de la operadora (#219): 400 limpio, nada guardado y nunca un 500. */
const { hotelB } = inject('entorno');
let sesiones: Sesion[];
let turno = 0;
let marca: number;
let revision: number;
let antes: object[];
/** Entre varias operadoras: cada una guarda hasta 60 veces por minuto. */
const token = (): string => sesiones[(turno += 1) % sesiones.length]!.token;

usarIpsDesde(68);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  sesiones = [];
  for (const persona of [hotelB, hotelB.administrador]) sesiones.push(await operador(persona));
  revision = await dejarBorrador(token());
  antes = await fotoOfertas();
});
afterAll(quitarOperadores);

const oferta = (planes: unknown, sueltos: unknown = []) => ({ revision, planes, sueltos });
async function malo(cuerpo: unknown, muestra: string): Promise<void> {
  const r = await guardar(token(), cuerpo);
  limpio(r, 400, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_OFERTA);
}

describe('forma y tamaño', () => {
  it('campos de más o de menos en cada nivel, y __proto__ en el JSON crudo', async () => {
    for (const cuerpo of [
      { ...oferta([plan()]), numero: 1 },
      { ...oferta([plan()]), publicar: true },
      { ...oferta([plan()]), empresaId: 'x' },
      oferta([plan({ orden: 1 })]),
      oferta([plan()], [{ modulo: 'motor-reservas', precio: '39000', numero: 1 }]),
      oferta(null),
      oferta({}),
      oferta([null]),
      oferta([[]]),
      { revision, planes: [] },
      {},
      [],
      null,
    ])
      await malo(cuerpo, JSON.stringify(cuerpo).slice(0, 80));
    const bueno = JSON.stringify(oferta([plan()]));
    const colar = (tras: string, extra: string) => {
      const i = bueno.indexOf(tras) + tras.length;
      return bueno.slice(0, i) + extra + bueno.slice(i);
    };
    for (const crudo of [
      colar('{', '"__proto__":{"rol":"dueno"},'),
      colar('[{', '"__proto__":{"recomendado":true},'),
      colar('[{', '"constructor":{"prototype":{"x":1}},'),
      bueno.slice(0, -1),
      '"texto"',
      '',
    ]) {
      const r = await pedir('PUT', BORRADOR, {
        crudo,
        cabeceras: { Authorization: `Bearer ${token()}` },
        desde: ipNueva(),
      });
      limpio(r, 400, crudo.slice(0, 60));
    }
    expect(({} as Record<string, unknown>)['rol']).toBeUndefined();
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('listas enormes: rechazo rápido y una respuesta que no crece con lo enviado', async () => {
    const planes = Array.from({ length: 300 }, () => plan());
    for (const [cuerpo, muestra] of [
      [oferta(planes), '300 planes'],
      [oferta(planes.slice(0, 7)), '7 planes'],
      [oferta(Array(40_000).fill(0)), '40.000 ceros como planes'],
      [oferta([plan({ modulos: Array(40_000).fill(0) })]), '40.000 módulos'],
      [oferta([plan()], Array(40_000).fill(0)), '40.000 sueltos'],
      [oferta([plan({ nombre: 'x'.repeat(5_000_000) })]), '5 MB'],
    ] as const) {
      const inicio = Date.now();
      const r = await guardar(token(), cuerpo);
      expect([400, 413], muestra).toContain(r.estado);
      expect(Date.now() - inicio, muestra).toBeLessThan(3_000);
      expect.soft(r.texto.length, muestra).toBeLessThan(200_000);
    }
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('revisión fuera de int4, fraccionaria, en texto o ausente, al guardar y al publicar', async () => {
    for (const mala of [
      0,
      -1,
      1.5,
      2 ** 31 - 1,
      2 ** 31,
      2 ** 53,
      1e308,
      '1',
      null,
      undefined,
      [1],
      {},
    ]) {
      await malo({ ...oferta([plan()]), revision: mala }, `guardar ${JSON.stringify(mala)}`);
      const r = await enviar(token(), 'POST', PUBLICACIONES, { revision: mala });
      // Publicar tiene 20 por hora y cuenta: lo que pase de ahí se frena antes de leerse.
      limpio(r, 400, `publicar ${JSON.stringify(mala)}`);
    }
    for (const r of [
      await guardar(token(), { ...oferta([plan()]), revision: 2 ** 31 - 2 }),
      await publicar(token(), 2 ** 31 - 2),
    ])
      expect(r.json).toMatchObject({ estado: 409, codigo: 'oferta.borrador_cambio' });
    expect(await revisionActual()).toBe(revision);
  });

  it('nada de esto dejó un error interno en el registro', () => {
    expect(registroDesde(marca)).not.toMatch(FUGA_OFERTA);
  });
});
