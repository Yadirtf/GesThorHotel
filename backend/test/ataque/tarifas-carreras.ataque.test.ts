import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { estados, eventosDe, FUGA, registroDesde, TIPOS } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles, SEDES } from './apoyo-sedes';
import {
  contar,
  fotoTarifas,
  FUGA_TARIFAS,
  precios,
  rellenarTemporadas,
  sembrarTarifa,
  sinFuga,
  type TarifaSembrada,
  TARIFAS,
  temporada,
  TEMPORADAS,
  tipoNuevo,
} from './apoyo-tarifas';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Carreras, reintentos, tope y frenos en tarifas y temporadas (#71). */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
usarIpsDesde(235);
const marca = registroDesde().length;
let llamar: Llamar;
let mia: TarifaSembrada;

beforeEach(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
  mia = await sembrarTarifa(llamar);
});
afterAll(restaurarHoteles);

const aLaVez = (pedir: (i: number) => Promise<Respuesta>, n = 20) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));
const entre = (rs: readonly Respuesta[], posibles: readonly number[]) => {
  for (const r of rs) {
    expect(posibles, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
};
const dia = (i: number) => `2036-03-${String(i + 1).padStart(2, '0')}`;

describe('temporadas: veinte a la vez', () => {
  it('cruzadas entre sí: entra una sola y las demás 409', async () => {
    const rs = await aLaVez((i) =>
      llamar('POST', TEMPORADAS, temporada(mia.tipoId, { desde: dia(i), hasta: dia(25) })),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 19 });
    expect(new Set(rs.filter((r) => r.estado === 409).map(codigo))).toEqual(
      new Set(['temporada.cruzada']),
    );
    expect(await contar('temporadas', centro)).toBe(2);
  });

  it('mover varias a las mismas fechas: solo una llega', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      const t = temporada(mia.tipoId, { desde: dia(i), hasta: dia(i) });
      sinFuga(await llamar('POST', TEMPORADAS, t), 201, 'siembra');
      ids.push(t.temporadaId);
    }
    const destino = { desde: '2037-01-01', hasta: '2037-01-31' };
    const rs = await aLaVez((i) => llamar('PATCH', `${TEMPORADAS}/${ids[i]}`, destino), 10);
    expect(estados(rs)).toEqual({ 200: 1, 409: 9 });
  });

  it('el mismo id repetido: 201 siempre, una fila y un evento; con otros datos, 409', async () => {
    const t = temporada(mia.tipoId, { desde: dia(0), hasta: dia(1) });
    const variantes = [t, { ...t, temporadaId: t.temporadaId.toUpperCase() }];
    const rs = await aLaVez((i) => llamar('POST', TEMPORADAS, variantes[i % 2]));
    expect(estados(rs)).toEqual({ 201: 20 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await contar('temporadas', centro)).toBe(2);
    expect(await eventosDe(empresaId, t.temporadaId)).toEqual(['tarifas.temporada-creada']);
    for (const otra of [{ nombre: 'Otra' }, { hasta: dia(2) }, { precios: precios(mia.tipoId) }]) {
      const r = await llamar('POST', TEMPORADAS, { ...t, ...otra });
      expect([r.estado, codigo(r)]).toEqual([409, 'temporada.id_en_uso']);
    }
  });

  it('el mismo id desde dos sedes: queda en una sola', async () => {
    const enPlaya = await como('dueno', 'hotelA', playa);
    const deAlla = await tipoNuevo(enPlaya);
    const temporadaId = randomUUID();
    const t = (tipoId: string) => temporada(tipoId, { temporadaId, desde: dia(0), hasta: dia(1) });
    const rs = await aLaVez((i) =>
      i % 2 ? llamar('POST', TEMPORADAS, t(mia.tipoId)) : enPlaya('POST', TEMPORADAS, t(deAlla)),
    );
    expect(estados(rs)).toEqual({ 201: 10, 409: 10 });
    expect((await contar('temporadas', centro)) + (await contar('temporadas', playa))).toBe(2);
  });

  it('editar contra eliminar: gana una eliminación y no quedan precios huérfanos', async () => {
    const ruta = `${TEMPORADAS}/${mia.temporadaId}`;
    const rs = await aLaVez((i) =>
      i % 5 === 4
        ? llamar('DELETE', ruta)
        : llamar('PATCH', ruta, {
            nombre: `Cambio ${i}`,
            precios: precios(mia.tipoId, `${i + 1}000`),
          }),
    );
    entre(rs, [200, 204, 404]);
    expect(estados(rs)[204]).toBe(1);
    expect(await contar('temporadas', centro)).toBe(0);
    expect(await contar('precios_temporada', centro)).toBe(0);
    const eventos = await eventosDe(empresaId, mia.temporadaId);
    expect(eventos.filter((e) => e === 'tarifas.temporada-eliminada')).toHaveLength(1);
  });

  it('a un cupo del tope de 60 entra una sola; llena, se puede editar pero no crear', async () => {
    await rellenarTemporadas(empresaId, centro, 58);
    const rs = await aLaVez((i) =>
      llamar('POST', TEMPORADAS, temporada(mia.tipoId, { desde: dia(i), hasta: dia(i) })),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 19 });
    const topadas = rs.filter((r) => r.estado === 409).map(codigo);
    expect(new Set(topadas)).toEqual(new Set(['temporada.tope_alcanzado']));
    expect(await contar('temporadas', centro)).toBe(60);
    const editar = await llamar('PATCH', `${TEMPORADAS}/${mia.temporadaId}`, { nombre: 'Llena' });
    sinFuga(editar, 200, 'editar con el tope lleno');
    expect(((await llamar('GET', TARIFAS)).json?.temporadas as unknown[]).length).toBe(60);
  });
});

describe('tarifas: carreras con el inventario y el freno', () => {
  it('eliminar el tipo mientras se le pone precio base y de temporada: sin 500 ni huérfanos', async () => {
    const vecino = await tipoNuevo(llamar);
    for (let vuelta = 0; vuelta < 8; vuelta += 1) {
      const tipoId = await tipoNuevo(llamar);
      const lista = [
        ...precios(tipoId, `${vuelta + 2}000`),
        ...precios(vecino, `${vuelta + 3}000`),
      ];
      const t = temporada(tipoId, { desde: dia(vuelta), hasta: dia(vuelta), precios: lista });
      const ataques: [string, string, unknown?][] = [
        ['POST', TEMPORADAS, t],
        ['PATCH', TARIFAS, { precios: [...lista].reverse() }],
        ['PATCH', `${TEMPORADAS}/${mia.temporadaId}`, { precios: lista }],
      ];
      // El borrado sale cada vez más tarde: a veces gana él y a veces quien pone el precio.
      const borrar = esperar(vuelta * 3).then(() => llamar('DELETE', `${TIPOS}/${tipoId}`));
      const rs = await Promise.all([borrar, ...ataques.map((a) => llamar(...a))]);
      entre(rs, [200, 201, 204, 400]);
      for (const r of rs.filter((x) => x.estado === 400)) {
        expect(codigo(r)).toBe('tarifa.tipo_invalido');
      }
      expect((await llamar('GET', TARIFAS)).texto).not.toContain(tipoId);
      expect(JSON.stringify(await fotoTarifas(empresaId))).not.toContain(tipoId);
    }
  });

  it('el mismo precio base veinte veces: un solo evento, con montos exactos en texto', async () => {
    const tipoId = await tipoNuevo(llamar);
    const cuerpo = { precios: precios(tipoId, '99999999') };
    expect(estados(await aLaVez(() => llamar('PATCH', TARIFAS, cuerpo)))).toEqual({ 200: 20 });
    const eventos = await eventosDe(empresaId, tipoId);
    expect(eventos.filter((e) => e === 'tarifas.base-cambiada')).toHaveLength(1);
  });

  it('una ráfaga de 60 sobre una sede: 503 con espera a las que no caben, y otra sede sigue', async () => {
    const enPlaya = await como('dueno', 'hotelA', playa);
    const rafaga = aLaVez(
      (i) => llamar('PATCH', TARIFAS, { precios: precios(mia.tipoId, `${i + 1}000`) }),
      60,
    );
    sinFuga(await enPlaya('GET', TARIFAS), 200, 'otra sede durante la ráfaga');
    const rs = await rafaga;
    entre(rs, [200, 429, 503]);
    for (const r of rs.filter((x) => x.estado === 503)) {
      expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
    }
    expect(estados(rs)[200]).toBeGreaterThan(0);
    sinFuga(await llamar('GET', TARIFAS), 200, 'después de la ráfaga');
  });

  it('desactivar la sede con cambios en vuelo: se corta sin 500 y nada más se escribe', async () => {
    const dueno = await como('dueno', 'hotelA', playa);
    const enVuelo = aLaVez((i) =>
      llamar('PATCH', TARIFAS, { precios: precios(mia.tipoId, `${i + 1}000`) }),
    );
    expect((await dueno('POST', `${SEDES}/${centro}/desactivar`)).estado).toBe(204);
    entre(await enVuelo, [200, 403]);
    const antes = await fotoTarifas(empresaId);
    sinFuga(await llamar('GET', TARIFAS), 403, 'leer');
    sinFuga(await llamar('PATCH', TARIFAS, { precios: precios(mia.tipoId) }), 403, 'cambiar');
    sinFuga(await llamar('DELETE', `${TEMPORADAS}/${mia.temporadaId}`), 403, 'eliminar');
    expect(await fotoTarifas(empresaId)).toEqual(antes);
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_TARIFAS);
  });
});
