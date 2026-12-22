import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import {
  conPrecios,
  fotoTarifas,
  FUGA_TARIFAS,
  libre,
  type Peticion,
  precios,
  rechazados,
  sembrarTarifa,
  sinFuga,
  type TarifaSembrada,
  TARIFAS,
  TEMPORADAS,
} from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Listas, campos de más y cuerpos hostiles en tarifas (#71): 400 limpio, nada escrito y nunca un 500. */
const { hotelA, hotelB } = inject('entorno');
let mia: TarifaSembrada;
let marca = 0;

usarIpsDesde(120);
beforeAll(async () => {
  await restaurarHoteles();
  marca = registroDesde().length;
  mia = await sembrarTarifa(await como('administrador'));
});
afterAll(restaurarHoteles);

const laMia = () => `${TEMPORADAS}/${mia.temporadaId}`;
describe('tarifas: forma del cuerpo', () => {
  it('listas vacías, enormes, repetidas (también en mayúscula) o que no son lista: 400', async () => {
    const [uno] = precios(mia.tipoId);
    const muchos = (n: number) =>
      Array.from({ length: n }, () => ({ tipoId: randomUUID(), precio: '180000' }));
    const mayuscula = { ...uno, tipoId: mia.tipoId.toUpperCase() };
    const listas = [[], muchos(51), muchos(900), [uno, uno], [uno, mayuscula], { 0: uno }, [null]];
    const ids = [null, 1, '', 'x', `${mia.tipoId} `, `{${mia.tipoId}}`, mia.tipoId.slice(1)];
    await rechazados([
      ...[...listas, null, 'x', [[uno]], [{}]].flatMap((l) => conPrecios(mia, l)),
      ...ids.flatMap((id) => conPrecios(mia, [{ tipoId: id, precio: '180000' }])),
      ...ids.map((temporadaId): Peticion => [
        'POST',
        TEMPORADAS,
        libre(mia.tipoId, { temporadaId }),
      ]),
    ]);
  });

  it('campos de más, en la raíz y en cada precio: 400', async () => {
    const extras: Record<string, unknown>[] = [
      { sedeId: hotelA.sedeSinRol },
      { sede_id: hotelA.sedeSinRol },
      { empresaId: hotelB.empresaId },
      { id: randomUUID() },
      { moneda: 'USD' },
      { constructor: { prototype: { precio: '1' } } },
    ];
    await rechazados(
      extras.flatMap((extra): Peticion[] => [
        ...conPrecios(mia, [{ ...precios(mia.tipoId)[0], ...extra }]),
        ['PATCH', TARIFAS, { precios: precios(mia.tipoId), ...extra }],
        ['POST', TEMPORADAS, libre(mia.tipoId, extra)],
        ['PATCH', laMia(), { nombre: 'Otra', ...extra }],
      ]),
    );
    await rechazados([['PATCH', laMia(), { temporadaId: randomUUID() }]]);
  });

  it('__proto__, JSON roto, otro tipo de contenido y 2 MB: 4xx sin cambiar nada', async () => {
    const antes = await fotoTarifas(hotelA.empresaId);
    const base = {
      Authorization: `Bearer ${await tokenDe('administrador')}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    const veneno = '"__proto__":{"precio":"1000"}';
    const fila = JSON.stringify(precios(mia.tipoId)[0]);
    const casos: [string, string, string, number, string?][] = [
      ['PATCH', TARIFAS, `{${veneno},"precios":[${fila}]}`, 400],
      ['PATCH', TARIFAS, `{"precios":[{${veneno},${fila.slice(1)}]}`, 400],
      ['PATCH', laMia(), `{${veneno}}`, 400],
      ['POST', TEMPORADAS, `{${veneno},${JSON.stringify(libre(mia.tipoId)).slice(1)}`, 400],
      ...['{"precios":', '[]', 'null', '1', ''].map((crudo): [string, string, string, number] => [
        'PATCH',
        TARIFAS,
        crudo,
        400,
      ]),
      ['PATCH', TARIFAS, `{"precios":[${fila}]}`, 400, 'text/plain'],
      [
        'PATCH',
        TARIFAS,
        `precios[0][tipoId]=${mia.tipoId}`,
        400,
        'application/x-www-form-urlencoded',
      ],
      ['POST', TEMPORADAS, `{"nombre":"${'x'.repeat(2_000_000)}"}`, 413],
    ];
    for (const [metodo, ruta, crudo, estado, tipoContenido] of casos) {
      const cabeceras = { ...base, ...(tipoContenido ? { 'Content-Type': tipoContenido } : {}) };
      const r = await pedir(metodo, ruta, { crudo, cabeceras, desde: ipNueva() });
      sinFuga(r, estado, `${metodo} ${crudo.slice(0, 100)}`);
    }
    expect(await fotoTarifas(hotelA.empresaId)).toEqual(antes);
  });

  it('un cuerpo de 100 kB con miles de filas malas no devuelve una respuesta gigante', async () => {
    const llamar = await como('administrador');
    const malas = { precios: Array.from({ length: 30_000 }, () => ({})) };
    const r = await llamar('PATCH', TARIFAS, malas);
    sinFuga(r, 400, 'miles de filas');
    expect(r.texto.length).toBeLessThan(100_000);
  });

  it('en el registro no quedó SQL, pila, restricciones ni lo que mandó el atacante', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_TARIFAS);
    expect(registro).not.toMatch(/DROP TABLE|onerror|"stack"/);
  });
});
