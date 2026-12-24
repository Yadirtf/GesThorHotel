import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr } from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import {
  alojado,
  cuantasFirmas,
  decidir,
  firmada,
  firmar,
  hoja,
  limpiarFirmas,
  niega,
  noHay,
  pedidoDe,
  porNombre,
  quienFirma,
  sinFirmar,
  sinFuga,
  trazo,
  verFirma,
} from './apoyo-firmas';
import { consultar } from './apoyo-habitaciones';
import { type Leido, ponerContacto, revocar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, entraHoy, limpiasEnVenta } from './apoyo-llegadas';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Sin su permiso no se guarda ni se ve (#98, ADR-0032), y solo se firma la hoja que se mostró. */
const { hotelA } = inject('entorno');
let [rosa, luz, dueno]: Llamar[] = [];
let t: TipoSembrado;
let leido: Leido;
let turno = 0;

usarIpsDesde(31488);
beforeAll(async () => {
  await limpiarFirmas();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 12);
  [rosa, luz] = (await recepcionistas(2)).map((e) => e.llamar);
  leido = await ponerContacto('hotelA');
});
afterAll(async () => {
  await despedir();
  await limpiarFirmas();
});
const habitacion = () => t.ids[(turno += 1)]!;
const nuevo = async () => alojado(rosa!, t.tipoId, habitacion(), await quienFirma(leido));

/** Ni se muestra la hoja ni se firma, con o sin la huella buena. */
async function impedida(id: string, cuerpo: object, impide: string, codigo: string) {
  await sinFirmar(async () => {
    const r = await hoja(rosa!, id);
    sinFuga(r, 200, impide);
    expect(r.json).toMatchObject({ porFirmar: null, impide, firmada: null });
    expect(r.texto).not.toMatch(/qx|Zzkinqui/);
    for (const huella of ['0'.repeat(64), undefined])
      niega(await firmar(rosa!, id, { ...cuerpo, ...(huella && { huella }) }), codigo);
  });
}

describe('el permiso del huésped', () => {
  it('retirado antes de firmar: no se guarda; retirado después: no la ve nadie', async () => {
    const [antes, despues] = [await nuevo(), await nuevo()];
    const { cuerpo } = await pedidoDe(rosa!, antes);
    sinFuga(await revocar(rosa!, antes.huespedId), 200, 'revocar');
    await impedida(antes.id, cuerpo, 'sin-autorizacion', 'firma.sin_autorizacion');
    await firmada(rosa!, despues);
    sinFuga(await revocar(rosa!, despues.huespedId), 200, 'revocar');
    await sinFirmar(async () => {
      for (const llamar of [rosa!, dueno!])
        niega(await verFirma(llamar, despues.id, despues.llegadaId), 'firma.sin_autorizacion');
      const r = await hoja(rosa!, despues.id);
      expect(r.json).toMatchObject({ porFirmar: null, firmada: { seVe: false } });
      expect(r.texto).not.toMatch(/qx|Zzkinqui/);
    });
  });

  it('con un texto que no la nombra: se dice, y no se guarda', async () => {
    const una = await nuevo();
    const { cuerpo } = await pedidoDe(rosa!, una);
    for (const version of ['2026-12-22', '2026-12-24']) {
      await decidir(una.huespedId, 'otorgada', version);
      await impedida(una.id, cuerpo, 'falta-permiso', 'firma.texto_no_la_cubre');
    }
  });

  it('la autorización que la cubría queda escrita con ella', async () => {
    const una = await nuevo();
    await decidir(una.huespedId, 'revocada');
    await decidir(una.huespedId);
    await firmada(rosa!, una);
    const [f] = await consultar<{ n: number }>(
      'SELECT autorizacion AS n FROM firmas_llegada WHERE llegada_id = $1',
      [una.llegadaId],
    );
    expect(f?.n).toBe(4);
  });

  it('sin huésped anotado, o con la estadía terminada, no hay qué firmar', async () => {
    const id = await entraHoy(rosa!, t.tipoId, habitacion(), await quienFirma(leido));
    const llegadaId = await alojada(rosa!, id);
    const cuerpo = { llegadaId, huella: '1'.repeat(64), firma: trazo() };
    await impedida(id, cuerpo, 'falta-huesped', 'firma.falta_huesped');
    const vieja = await nuevo();
    const p = await pedidoDe(rosa!, vieja);
    await correr(vieja.id, -3, -1);
    await impedida(vieja.id, p.cuerpo, 'ya-termino', 'reserva.ya_termino');
  });
});

describe('la hoja que se mostró', () => {
  it('una huella inventada, de otra reserva o de antes de un cambio no sirve', async () => {
    const [una, otra] = [await nuevo(), await nuevo()];
    const [p, q] = [await pedidoDe(rosa!, una), await pedidoDe(rosa!, otra)];
    const cambios = [
      ['UPDATE huespedes SET nombres = $2 WHERE id = $1', una.huespedId, 'Caroqx'],
      ['UPDATE habitaciones SET numero = $2 WHERE id = $1', t.ids[turno - 1], 'ZZ-91'],
      ['UPDATE sedes SET nombre = $2 WHERE id = $1', hotelA.sedeId, 'Sede Ataqueqx'],
    ] as const;
    const [sede] = await consultar<{ nombre: string }>('SELECT nombre FROM sedes WHERE id = $1', [
      hotelA.sedeId,
    ]);
    await sinFirmar(async () => {
      for (const huella of ['0'.repeat(64), q.cuerpo.huella])
        niega(await firmar(rosa!, una.id, { ...p.cuerpo, huella }), 'firma.hoja_cambio');
      let { huella } = p.cuerpo;
      for (const [sql, id, valor] of cambios) {
        await consultar(sql, [id, valor]);
        niega(await firmar(rosa!, una.id, { ...p.cuerpo, huella }), 'firma.hoja_cambio', sql);
        const nueva = await pedidoDe(rosa!, una);
        expect(nueva.cuerpo.huella).not.toBe(huella);
        expect(JSON.stringify(nueva.hoja)).toContain(valor);
        huella = nueva.cuerpo.huella;
      }
    });
    const { hoja: mostrada } = await firmada(rosa!, una);
    // Lo firmado no cambia aunque después cambie todo lo demás.
    await consultar(cambios[2][0], [hotelA.sedeId, sede!.nombre]);
    await consultar(cambios[0][0], [una.huespedId, 'Danqx']);
    expect((await verFirma(rosa!, una.id, una.llegadaId)).json?.hoja).toEqual(mostrada);
  });

  it('repetirla responde lo mismo; otra firma u otra huella, que ya estaba', async () => {
    const una = await nuevo();
    const { cuerpo, en } = await firmada(rosa!, una);
    await sinFirmar(async () => {
      expect((await firmar(luz!, una.id, cuerpo)).json).toEqual({ en });
      for (const cambios of [
        { firma: trazo(1) },
        { firma: porNombre('Anaqx Zzkinqui') },
        { huella: '0'.repeat(64) },
      ])
        niega(await firmar(luz!, una.id, { ...cuerpo, ...cambios }), 'firma.ya_registrada');
    });
    expect(await cuantasFirmas(una.llegadaId)).toBe(1);
    noHay(await verFirma(rosa!, una.id, una.id), 'el id de la reserva no es el de la llegada');
  });
});
