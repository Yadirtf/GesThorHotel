import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  cuantas,
  estados,
  eventosDe,
  foto,
  FUGA,
  HABITACIONES,
  limpio,
  lote,
  pisoNuevo,
  PISOS,
  registroDesde,
  rellenar,
  type Sembrado,
  sembrar,
  tipo,
  TIPOS,
} from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles, SEDES } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Carreras, topes, reintentos y sede desactivada en el inventario (#65, #187). */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
usarIpsDesde(150);
const marca = registroDesde().length;
let llamar: Llamar;
let mio: Sembrado;

beforeEach(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
  mio = await sembrar(llamar);
});
afterAll(restaurarHoteles);

const aLaVez = (pedir: (i: number) => Promise<Respuesta>, n = 20) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));

const idsDelLote = (r: Respuesta): string[] =>
  (r.json?.habitaciones as { habitacionId: string }[]).map((h) => h.habitacionId);

describe('inventario: veinte a la vez', () => {
  it('el mismo número con ids distintos: una gana y las demás 409', async () => {
    const rs = await aLaVez(() => llamar('POST', HABITACIONES, lote(mio.tipoId, ['201'])));
    expect(estados(rs)).toEqual({ 201: 1, 409: 19 });
    expect(await cuantas('habitaciones', centro)).toBe(2);
  });

  it('el mismo lote con piso nuevo: todas 201, una sola fila y un solo evento', async () => {
    const piso = pisoNuevo();
    const l = lote(mio.tipoId, ['201', '202'], piso);
    const rs = await aLaVez(() => llamar('POST', HABITACIONES, l));
    expect(estados(rs)).toEqual({ 201: 20 });
    const pedidos = l.habitaciones.map((h) => h.habitacionId).sort();
    for (const r of rs) expect(idsDelLote(r).sort()).toEqual(pedidos);
    expect(await cuantas('habitaciones', centro)).toBe(3);
    const eventos = await eventosDe(empresaId, piso.pisoId);
    expect(eventos).toEqual(['habitaciones.creadas', 'habitaciones.piso-creado']);
  });

  it('el mismo tipo repetido: 201 siempre y uno solo; con otros datos: 409', async () => {
    const t = tipo();
    expect(estados(await aLaVez(() => llamar('POST', TIPOS, t)))).toEqual({ 201: 20 });
    expect(await eventosDe(empresaId, t.tipoId)).toEqual(['habitaciones.tipo-creado']);
    const otro = await llamar('POST', TIPOS, { ...t, capacidad: 9 });
    expect([otro.estado, codigo(otro)]).toEqual([409, 'tipo_habitacion.id_en_uso']);
  });

  it('el mismo id desde dos sedes: queda en una sola y nunca hay 500', async () => {
    const enPlaya = await como('dueno', 'hotelA', playa);
    const deAlla = await sembrar(enPlaya);
    const habitacionId = randomUUID();
    const cuerpo = (tipoId: string) => ({
      tipoId,
      piso: null,
      habitaciones: [{ habitacionId, numero: '700' }],
    });
    const rs = await aLaVez((i) =>
      i % 2
        ? llamar('POST', HABITACIONES, cuerpo(mio.tipoId))
        : enPlaya('POST', HABITACIONES, cuerpo(deAlla.tipoId)),
    );
    expect(estados(rs)).toEqual({ 201: 10, 409: 10 });
    expect((await cuantas('habitaciones', centro)) + (await cuantas('habitaciones', playa))).toBe(
      3,
    );
  });

  it('eliminar, desactivar y mover lo mismo: solo 2xx, 400, 404 o 409, sin huérfanas', async () => {
    const h = `${HABITACIONES}/${mio.habitacionId}`;
    const ataques: [string, string, unknown?][] = [
      ['DELETE', `${TIPOS}/${mio.tipoId}`],
      ['DELETE', `${PISOS}/${mio.pisoId}`],
      ['PATCH', h, { pisoId: null }],
      ['POST', `${h}/desactivar`],
      ['DELETE', h],
    ];
    const rs = await aLaVez((i) => llamar(...ataques[i % ataques.length]!));
    for (const r of rs) {
      expect([200, 204, 404, 409], r.texto).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA);
    }
    expect(await cuantas('habitaciones', centro)).toBe(0);
  });
});

describe('inventario: topes por sede con veinte a la vez', () => {
  it('a un cupo de 50 pisos, 50 tipos y 500 habitaciones: entra una sola de cada una', async () => {
    await rellenar(empresaId, centro, mio.tipoId, { pisos: 48, tipos: 48, habitaciones: 498 });
    const tipos = await aLaVez(() => llamar('POST', TIPOS, tipo()));
    expect(estados(tipos)).toEqual({ 201: 1, 409: 19 });
    const lotes = await aLaVez((i) =>
      llamar('POST', HABITACIONES, lote(mio.tipoId, [`T${i}`], pisoNuevo())),
    );
    expect(estados(lotes)).toEqual({ 201: 1, 409: 19 });
    const totales = [
      await cuantas('pisos', centro),
      await cuantas('tipos_habitacion', centro),
      await cuantas('habitaciones', centro),
    ];
    expect(totales).toEqual([50, 50, 500]);
    const sobra = await llamar('POST', HABITACIONES, lote(mio.tipoId, ['X1']));
    expect([sobra.estado, codigo(sobra)]).toEqual([409, 'habitacion.tope_alcanzado']);
    const lista = await llamar('GET', HABITACIONES);
    expect((lista.json?.habitaciones as unknown[]).length).toBe(500);
  });

  it('un lote que pasaría de 500 no entra a medias, ni desactivar abre cupo', async () => {
    await rellenar(empresaId, centro, mio.tipoId, { habitaciones: 498 });
    const h = `${HABITACIONES}/${mio.habitacionId}/desactivar`;
    expect((await llamar('POST', h)).estado).toBe(204);
    const r = await llamar('POST', HABITACIONES, lote(mio.tipoId, ['X1', 'X2'], pisoNuevo()));
    expect([r.estado, codigo(r)]).toEqual([409, 'habitacion.tope_alcanzado']);
    expect(await cuantas('habitaciones', centro)).toBe(499);
    expect(await cuantas('pisos', centro)).toBe(1);
  });
});

describe('inventario: reintentos', () => {
  it('repetir cambios no repite eventos; el lote a medias o con otro número da 409', async () => {
    const h = `${HABITACIONES}/${mio.habitacionId}`;
    for (let i = 0; i < 3; i += 1) limpio(await llamar('POST', `${h}/desactivar`), 204, 'otra vez');
    const eventos = await eventosDe(empresaId, mio.habitacionId);
    expect(eventos.filter((e) => e === 'habitaciones.desactivada')).toHaveLength(1);
    const l = lote(mio.tipoId, ['201', '202']);
    limpio(await llamar('POST', HABITACIONES, l), 201, 'lote');
    const [a, b] = l.habitaciones;
    for (const habitaciones of [
      [a, { ...b, numero: '203' }],
      [a, { habitacionId: randomUUID(), numero: '204' }],
    ]) {
      const r = await llamar('POST', HABITACIONES, { ...l, habitaciones });
      expect([r.estado, codigo(r)]).toEqual([409, 'habitacion.id_en_uso']);
    }
    for (const estado of [204, 404]) limpio(await llamar('DELETE', h), estado, 'eliminar');
  });

  it('el reintento de un lote devuelve las habitaciones en el orden en que se pidieron', async () => {
    const l = lote(mio.tipoId, ['201', '202']);
    const primera = await llamar('POST', HABITACIONES, l);
    const h = `${HABITACIONES}/${l.habitaciones[0]!.habitacionId}`;
    for (const numero of ['209', '201']) limpio(await llamar('PATCH', h, { numero }), 200, numero);
    expect(idsDelLote(await llamar('POST', HABITACIONES, l))).toEqual(idsDelLote(primera));
  });

  it('el mismo lote con otro nombre de piso no es un reintento: 409, no un 201 que lo ignora', async () => {
    const piso = pisoNuevo('Terraza');
    const l = lote(mio.tipoId, ['201'], piso);
    limpio(await llamar('POST', HABITACIONES, l), 201, 'lote');
    const otro = { ...l, piso: { ...piso, nombre: 'Sótano' } };
    limpio(await llamar('POST', HABITACIONES, otro), 409, 'mismo id de piso, otro nombre');
  });
});

describe('inventario: sede desactivada con la sesión abierta', () => {
  it('se corta al instante, sin 500 en las que iban en vuelo, y vuelve igual al reactivarla', async () => {
    const dueno = await como('dueno', 'hotelA', playa);
    const enVuelo = aLaVez((i) => llamar('POST', HABITACIONES, lote(mio.tipoId, [`V${i}`])));
    const corte = await dueno('POST', `${SEDES}/${centro}/desactivar`);
    expect(corte.estado).toBe(204);
    for (const r of await enVuelo) expect([201, 403], r.texto).toContain(r.estado);
    const antes = await foto(empresaId);
    const h = `${HABITACIONES}/${mio.habitacionId}`;
    for (const quien of [llamar, await como('dueno', 'hotelA', centro)]) {
      limpio(await quien('GET', HABITACIONES), 403, 'leer');
      limpio(await quien('POST', HABITACIONES, lote(mio.tipoId, ['W1'])), 403, 'crear');
      limpio(await quien('POST', TIPOS, tipo()), 403, 'tipo');
      limpio(await quien('PATCH', h, { numero: 'W2' }), 403, 'editar');
      limpio(await quien('DELETE', h), 403, 'eliminar');
    }
    expect(await foto(empresaId)).toEqual(antes);
    expect((await dueno('POST', `${SEDES}/${centro}/reactivar`)).estado).toBe(204);
    limpio(await llamar('GET', HABITACIONES), 200, 'de vuelta');
    expect(registroDesde(marca)).not.toMatch(FUGA);
  });
});
