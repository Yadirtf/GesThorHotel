import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  cuantas,
  estados,
  eventosDe,
  HABITACIONES,
  limpio,
  lote,
  rellenar,
  TIPOS,
} from './apoyo-habitaciones';
import { codigo } from './apoyo-invitaciones';
import {
  aceptada,
  admin,
  carga,
  conTipo,
  entregar,
  envejecerCarga,
  fila,
  IMPORTACIONES,
  limpiarImportaciones,
  sinRastro,
  subir,
  ver,
} from './apoyo-importaciones';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { usarIpsDesde } from './cliente';

/** Cargas desde Excel (#78) a la vez, repetidas, contra los topes de la sede y los de la cuenta. */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
let yo: Empleado;
let otro: Empleado;
let tipoId: string;

usarIpsDesde(120);
beforeEach(async () => {
  await limpiarImportaciones();
  [yo, otro] = [await admin(), await admin()];
  tipoId = await conTipo(yo.llamar);
});
afterAll(async () => {
  await despedir();
  await limpiarImportaciones();
});

const procesar = (importacionId: string) => entregar({ ...hotelA, carga: { importacionId } });
const solicitadas = async (id: string) =>
  (await eventosDe(empresaId, id)).filter((t) => t.endsWith('importacion-solicitada')).length;

describe('peticiones a la vez', () => {
  it('la misma diez veces: todas 202, una sola carga y un solo evento', async () => {
    const c = carga([fila('101'), fila('102')]);
    const rs = await Promise.all(
      Array.from({ length: 10 }, (_, i) => subir((i % 2 ? yo : otro).llamar, c)),
    );
    expect(estados(rs)).toEqual({ 202: 10 });
    expect(await solicitadas(c.importacionId)).toBe(1);
  });

  it('diez distintas: entra una y las demás esperan', async () => {
    const rs = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        subir((i % 2 ? yo : otro).llamar, carga([fila(String(200 + i))])),
      ),
    );
    expect(estados(rs)).toEqual({ 202: 1, 409: 9 });
    for (const r of rs.filter((x) => x.estado === 409)) {
      sinRastro(r, 409, 'en curso');
      expect(codigo(r)).toBe('importacion.en_curso');
    }
  });

  it('el mismo id desde dos sedes: queda en una sola y nunca hay 500', async () => {
    const alla = await admin('hotelA', playa);
    await conTipo(alla.llamar);
    const c = carga([fila('101')]);
    const rs = await Promise.all(
      Array.from({ length: 10 }, (_, i) => subir((i % 2 ? yo : alla).llamar, c)),
    );
    expect(estados(rs)).toEqual({ 202: 5, 409: 5 });
    expect(await solicitadas(c.importacionId)).toBe(1);
  });

  it('el mismo id con otras filas u otro orden: 409 pendiente y terminada; igual, el resultado', async () => {
    const c = carga([fila('101'), fila('102')]);
    sinRastro(await subir(yo.llamar, c), 202, 'primera');
    const distintas = [[...c.filas].reverse(), [fila('101')], [fila('101 '), fila('102')]];
    const rechazadas = async (e: Empleado) => {
      for (const filas of distintas) {
        const r = await subir(e.llamar, { ...c, filas });
        expect([r.estado, codigo(r)]).toEqual([409, 'importacion.id_en_uso']);
      }
    };
    await rechazadas(yo);
    await procesar(c.importacionId);
    await rechazadas(otro);
    const r = await subir(otro.llamar, { ...c, importacionId: c.importacionId.toUpperCase() });
    expect(r.json).toMatchObject({ estado: 'lista', creadas: 2 });
    expect(await solicitadas(c.importacionId)).toBe(1);
  });
});

describe('mientras se procesa', () => {
  it('entregada ocho veces a la vez que el alta a mano del mismo número: una de cada una', async () => {
    const id = await aceptada(yo.llamar, [fila('101', { piso: 'P1' }), fila('102')]);
    const [mano] = await Promise.all([
      yo.llamar('POST', HABITACIONES, lote(tipoId, ['102', '103'])),
      ...Array.from({ length: 8 }, () => procesar(id)),
    ]);
    expect([201, 409], mano.texto).toContain(mano.estado);
    expect(await cuantas('habitaciones', centro)).toBe(mano.estado === 201 ? 3 : 2);
    const listas = (await eventosDe(empresaId, id)).filter((t) => t === 'habitaciones.importadas');
    expect(listas).toHaveLength(1);
  });

  it('a la vez que se elimina el tipo: o se crean, o queda fallida, sin medias tintas', async () => {
    const id = await aceptada(yo.llamar, [fila('101', { piso: 'Nuevo' })]);
    const [borrado] = await Promise.all([
      yo.llamar('DELETE', `${TIPOS}/${tipoId}`),
      procesar(id),
      procesar(id),
    ]);
    expect([204, 409], borrado.texto).toContain(borrado.estado);
    const n = borrado.estado === 204 ? 0 : 1;
    const r = await ver(yo.llamar, id);
    expect(r.json).toMatchObject({ estado: n ? 'lista' : 'fallida', creadas: n || null });
    expect([await cuantas('habitaciones', centro), await cuantas('pisos', centro)]).toEqual([n, n]);
  });

  it('una demorada se reemplaza y su evento atrasado ya no crea nada; la vencida tampoco', async () => {
    const vieja = await aceptada(yo.llamar, [fila('101')]);
    await envejecerCarga(vieja, 3);
    const [a, b] = await Promise.all(['102', '103'].map((n) => subir(yo.llamar, carga([fila(n)]))));
    expect([a!.estado, b!.estado].sort()).toEqual([202, 409]);
    const nueva = (a!.estado === 202 ? a : b)!.json!.importacionId as string;
    await procesar(vieja);
    expect(await cuantas('habitaciones', centro)).toBe(0);
    expect((await ver(yo.llamar, vieja)).json).toMatchObject({ estado: 'fallida' });
    await envejecerCarga(nueva, 61);
    await procesar(nueva);
    expect((await ver(yo.llamar, nueva)).json).toMatchObject({ estado: 'fallida' });
    expect(await cuantas('habitaciones', centro)).toBe(0);
  });
});

describe('topes', () => {
  it('500 habitaciones y 50 pisos: ni al pedir ni con el inventario llenándose después', async () => {
    await rellenar(empresaId, centro, tipoId, { habitaciones: 498, pisos: 49 });
    const pasada = await subir(yo.llamar, carga(['1', '2', '3'].map((n) => fila(n))));
    sinRastro(pasada, 400, '501');
    expect(pasada.json?.campos).toHaveProperty('filas');
    const pisos = ['A', 'B'].map((piso) => fila(piso, { piso }));
    sinRastro(await subir(yo.llamar, carga(pisos)), 400, '51 pisos');
    const id = await aceptada(yo.llamar, [fila('1', { piso: 'A' }), fila('2')]);
    limpio(await yo.llamar('POST', HABITACIONES, lote(tipoId, ['M1'])), 201, 'a mano');
    await procesar(id);
    expect((await ver(yo.llamar, id)).json).toMatchObject({
      estado: 'fallida',
      fallos: [{ codigo: 'habitacion.tope_alcanzado', valor: null }],
    });
    expect([await cuantas('habitaciones', centro), await cuantas('pisos', centro)]).toEqual([
      499, 49,
    ]);
  });

  it('subir: 6 por minuto y 30 por hora aunque cambie de red; otra cuenta sigue', async () => {
    const intento = () => subir(conToken(yo.token, centro), {});
    // La primera carga legítima de beforeEach no cuenta: solo creó el tipo.
    const rs = await Promise.all(Array.from({ length: 34 }, intento));
    expect(estados(rs)).toEqual({ 400: 6, 429: 28 });
    sinRastro(
      rs.find((r) => r.estado === 429)!,
      429,
      'límite',
    );
    sinRastro(await subir(otro.llamar, carga([fila('101')])), 202, 'otra cuenta');
    await esperar(61_000);
    expect((await intento()).estado).toBe(429);
  }, 120_000);

  it('ver: 60 por minuto entre las dos rutas', async () => {
    const rutas = ['ultima', randomUUID()];
    const rs = await Promise.all(
      Array.from({ length: 70 }, (_, i) =>
        conToken(yo.token, centro)('GET', `${IMPORTACIONES}/${rutas[i % 2]}`),
      ),
    );
    expect(estados(rs)[429]).toBe(10);
  });
});
