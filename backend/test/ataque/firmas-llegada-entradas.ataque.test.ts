import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { TipoSembrado } from './apoyo-disponibilidad';
import {
  alojado,
  firmada,
  firmar,
  hoja,
  limpiarFirmas,
  noHay,
  pedidoDe,
  type PorFirmar,
  porNombre,
  quienFirma,
  sinFirmar,
  sinFuga,
  trazo,
  verFirma,
} from './apoyo-firmas';
import { registroDesde } from './apoyo-habitaciones';
import { type Leido, letra, ponerContacto } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { limpiasEnVenta, rutaLlegada } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Trazos, nombres y cuerpos raros al firmar la llegada (#98). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let t: TipoSembrado;
let leido: Leido;
let a: PorFirmar;
let bien: Awaited<ReturnType<typeof pedidoDe>>['cuerpo'];
let [turno, habitacion] = [0, 0];

usarIpsDesde(32000);
beforeAll(async () => {
  await limpiarFirmas();
  t = await limpiasEnVenta(await como('dueno'), 12);
  personal = await recepcionistas(8);
  leido = await ponerContacto('hotelA');
  a = await nuevo();
  bien = (await pedidoDe(alguien(), a)).cuerpo;
});
afterAll(async () => {
  await despedir();
  await limpiarFirmas();
});
const quien = () => personal[(turno += 1) % personal.length]!;
const alguien = (): Llamar => quien().llamar;
const nuevo = async () =>
  alojado(alguien(), t.tipoId, t.ids[(habitacion += 1)]!, await quienFirma(leido));
const crudo = (metodo: string, ruta: string, texto: string, tipo = 'application/json') =>
  pedir(metodo, ruta, {
    ...{ crudo: texto, desde: ipNueva() },
    cabeceras: {
      ...{ Authorization: `Bearer ${quien().token}`, 'X-Gesthor-Sede': hotelA.sedeId },
      'Content-Type': tipo,
    },
  });
/** 400 sin repetir lo que se escribió. */
async function rechaza(cuerpo: unknown) {
  const muestra = JSON.stringify(cuerpo)?.slice(0, 160) ?? 'nada';
  const r = await firmar(alguien(), a.id, cuerpo);
  sinFuga(r, 400, muestra);
  expect(r.texto, muestra).not.toMatch(/qx|<script/);
}

describe('lo que no se entiende', () => {
  it('trazos rotos, fuera del recuadro, vacíos o de más: 400 y nada se guarda', () =>
    sinFirmar(async () => {
      const linea = (n: number) => Array.from({ length: n }, (_, i) => [i % 1001, 100]).flat();
      for (const trazos of [
        ...[null, 'x', {}, 1, [], [[]], [null], ['1,2'], [{ x: 1, y: 2 }], [[[1, 2]]]],
        ...[[[1]], [[1, 2, 3]], [[1, '2']], [[1.5, 2]], [[1, null]], [[true, 2]]],
        ...[[[-1, 10, ...linea(200)]], [[1001, 10, ...linea(200)]], [[10, 501, ...linea(200)]]],
        ...[[[1e21, 1]], [[Number.MAX_SAFE_INTEGER, 1]]],
        // Un toque, muchos puntos en el mismo sitio, o repartidos en trazos sueltos.
        ...[[[5, 5]], [Array.from({ length: 60 }, () => 5)], [linea(7)], [linea(50)]],
        ...[[linea(1501)], [linea(1000), linea(501)], Array.from({ length: 65 }, () => linea(9))],
      ])
        await rechaza({ ...bien, firma: { tipo: 'trazo', trazos } });
    }));

  it('nombres vacíos, invisibles, volteados o larguísimos: 400', () =>
    sinFirmar(async () => {
      for (const nombre of [
        ...[null, 1, ['Anaqx'], {}, '', '   ', 'A', '12345', '---', letra(0x200b, 0x200b)],
        ...[0, 0x200b, 0x202e, 0x2066, 0xad, 0xe000, 0x3164, 0xd800, 0xe0041].map(
          (c) => `Anaqx${letra(c)}Perez`,
        ),
        ...[`Anaqx${letra(0x301).repeat(9)}`, 'q'.repeat(162), 'qx'.repeat(20_000)],
      ])
        await rechaza({ ...bien, firma: porNombre(nombre) });
    }));
});

describe('cuerpos torcidos', () => {
  it('campos de más, de menos o de otro tipo: 400', () =>
    sinFirmar(async () => {
      const { firma, huella, llegadaId } = bien;
      for (const mal of [
        ...[null, [], 'x', 1, {}, [bien], { firma, huella }, { firma, llegadaId }],
        { huella, llegadaId },
        ...[null, 1, '', 'x', [llegadaId], { $ne: null }, `${llegadaId}'--`].map((x) => ({
          ...{ ...bien, llegadaId: x },
        })),
        ...[null, 1, '', huella.toUpperCase(), `${huella}\n`, `${huella}0`, [huella]].map((x) => ({
          ...{ ...bien, huella: x },
        })),
        ...[null, [], 'x', {}, { tipo: 'imagen', datos: 'x' }, { tipo: ['trazo'] }].map((x) => ({
          ...{ ...bien, firma: x },
        })),
        { ...bien, firma: { ...trazo(), tiempos: [1] } },
        { ...bien, firma: { ...trazo(), nombre: 'Anaqx' } },
        ...['empresaId', 'sedeId', 'huespedId', 'autorizacion', 'en', 'hoja', 'Anaqx'].map(
          (campo) => ({ ...bien, [campo]: randomUUID() }),
        ),
      ])
        if (mal && !Array.isArray(mal) && typeof mal === 'object' && 'Anaqx' in mal)
          sinFuga(await firmar(alguien(), a.id, mal), 400, 'campo con nombre');
        else await rechaza(mal);
      for (const x of [undefined, null, 1, 'x', [llegadaId], `${llegadaId} `])
        sinFuga(await verFirma(alguien(), a.id, x), 400, `ver ${String(x)}`);
    }));

  it('JSON roto, contaminado, enorme o de otro tipo, e ids torcidos: 4xx sin trazas', () =>
    sinFirmar(async () => {
      const texto = JSON.stringify({ ...bien, firma: porNombre('Anaqx Pérez') });
      const hondo = `{"firma":${'['.repeat(40_000)}${']'.repeat(40_000)}}`;
      const muchos = JSON.stringify({ ...bien, firma: { tipo: 'trazo', trazos: [[]] } });
      const gigante = `${muchos.slice(0, -4)}${'1,2,'.repeat(500_000)}1,2]]}}`;
      for (const [malo, tipo, esperados] of [
        [texto.slice(0, -1), 'application/json', [400]],
        [`Anaqx ${texto}`, 'application/json', [400]],
        [`{"__proto__":{"huella":"x"},${texto.slice(1)}`, 'application/json', [400]],
        [hondo, 'application/json', [400, 413]],
        [gigante, 'application/json', [400, 413]],
        [texto, 'text/plain', [400, 415]],
        ['llegadaId=1&huella=1', 'application/x-www-form-urlencoded', [400, 415]],
      ] as const)
        for (const [metodo, resto] of [
          ['PUT', 'firma'],
          ['POST', 'firma/ver'],
        ] as const) {
          const r = await crudo(metodo, `${rutaLlegada(a.id)}/${resto}`, malo, tipo);
          expect(esperados as readonly number[], r.texto.slice(0, 200)).toContain(r.estado);
          sinFuga(r, r.estado, tipo);
          expect(r.texto).not.toMatch(/qx/);
        }
      for (const id of ['x', '%00', "1'%20OR%20'1'='1", `${a.id}%0a`, `%7B${a.id}%7D`]) {
        noHay(await hoja(alguien(), id), id, 'reserva.no_encontrada');
        noHay(await firmar(alguien(), id, bien), id, 'reserva.no_encontrada');
        noHay(await verFirma(alguien(), id, a.llegadaId), id, 'reserva.no_encontrada');
      }
    }));
});

describe('lo que sí, al límite', () => {
  it('el dibujo más grande, el nombre más largo y uno con HTML vuelven tal cual, como JSON', async () => {
    const largo = Array.from({ length: 1500 }, (_, i) => [1000 - (i % 2), 500 - (i % 100)]).flat();
    const pedazos = Array.from({ length: 64 }, (_, i) => largo.slice(i * 46, i * 46 + 46));
    for (const firma of [
      { tipo: 'trazo', trazos: [largo] },
      { tipo: 'trazo', trazos: pedazos },
      porNombre('Ñ'.repeat(161)),
      porNombre(letra(0x20bb7).repeat(161)),
      porNombre('<script>alert("Ana")</script> $& \\u0000 {habitacion}'),
    ]) {
      const una = await nuevo();
      await firmada(alguien(), una, firma);
      const r = await verFirma(alguien(), una.id, una.llegadaId);
      sinFuga(r, 200, 'ver');
      expect(r.json?.firma).toEqual(firma);
      expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
      expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    }
  });

  it('un nombre con espacios raros o acentos separados es el mismo al repetirlo, y queda con uno normal', async () => {
    const una = await nuevo();
    const { cuerpo, en } = await firmada(
      alguien(),
      una,
      porNombre(`  José ${letra(0xfeff, 0x2028, 0xa0)} Pérez\n`),
    );
    const otra = porNombre('José Pérez'.normalize('NFD'));
    expect((await firmar(alguien(), una.id, { ...cuerpo, firma: otra })).json).toEqual({ en });
    const r = await verFirma(alguien(), una.id, una.llegadaId);
    expect(r.json?.firma).toEqual(porNombre('José Pérez'));
  });
});

it('nada de esto dejó errores del servidor ni nombres en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(/"level":(50|60)/);
  expect(registro).not.toMatch(/qx|script/);
});
