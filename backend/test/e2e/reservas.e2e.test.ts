import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { ConsultarReservas } from '../../src/modulos/reservas/aplicacion/consultar-reservas';
import { CrearReserva } from '../../src/modulos/reservas/aplicacion/crear-reserva';
import { HistorialDeHuesped } from '../../src/modulos/reservas/aplicacion/historial-de-huesped';
import { esquemaCrearReserva } from '../../src/modulos/reservas/presentacion/esquemas-reservas';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import {
  ANA,
  ANDINOS,
  RETIRADO,
  sedeEnMemoria,
  uuid,
} from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** POST y GET /reservas sobre HTTP (#80), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const RUTA = '/api/v1/reservas';
const sede = sedeEnMemoria(undefined, new Date().toISOString());
const conRol = (rol: 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
let siguiente = 5000;
const cuerpo = (cambios: object = {}) => ({
  reservaId: uuid((siguiente += 1)),
  tipoId: uuid(1),
  entrada: sumarDias(hoy, 10),
  salida: sumarDias(hoy, 12),
  personas: 2,
  huespedId: ANA,
  totalVisto: '360000.00',
  ...cambios,
});
const crear = (c: object) => a.con(a.api.post(RUTA), SEDE_1).send(c);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: CrearReserva, useValue: sede.crear },
    { provide: ConsultarReservas, useValue: sede.ultimas },
    { provide: HistorialDeHuesped, useValue: sede.historial },
  ]);
  app = a.app;
});
afterAll(() => app.close());

describe('historial de un huésped por HTTP', () => {
  const ver = (id: string) => a.con(a.api.get(`${RUTA}/de-huesped/${id}`), SEDE_1);

  it('404 si no existe o el id no sirve, 409 si retiró su autorización, 403 sin el permiso', async () => {
    conRol('recepcion');
    const vacio = await ver(ANA).expect(200);
    expect(vacio.body).toEqual({ reservas: [], hayMas: false });
    expect(vacio.headers['cache-control']).toContain('no-store');
    await ver(uuid(999)).expect(404);
    await ver('no-es-uuid').expect(404);
    const retirado = await ver(RETIRADO).expect(409);
    expect(retirado.body).toMatchObject({ codigo: 'reserva.historial_bloqueado' });
    conRol('contador');
    await ver(ANA).expect(403);
    await a.api.get(`${RUTA}/de-huesped/${ANA}`).expect(401);
  });
});

describe('reservas por HTTP', () => {
  it('recepción reserva y la ve en la lista; repetir el pedido da la misma', async () => {
    conRol('recepcion');
    const c = cuerpo();
    const r = await crear(c).expect(201);
    const { reservaId, entrada, salida, personas, totalVisto: total } = c;
    expect(r.body).toEqual({
      ...{ reservaId, entrada, salida, personas, total },
      ...{ numero: 1001, tipo: 'Doble', huesped: 'Ana Pérez' },
      ...{
        plan: null,
        compania: null,
        grupo: null,
        cancelacion: null,
        llegada: null,
        cierre: null,
        cancelable: ['huesped', 'hotel'],
      },
    });
    expect(r.headers['cache-control']).toContain('no-store');
    expect((await crear(c).expect(201)).body).toEqual(r.body);
    const lista = await a.con(a.api.get(RUTA), SEDE_1).expect(200);
    expect(lista.body).toEqual({ reservas: [r.body], siguiente: null });
    expect(lista.headers['cache-control']).toContain('no-store');
  });

  it('los demás roles y quien no entró, no', async () => {
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await crear(cuerpo()).expect(403);
      await a.con(a.api.get(RUTA), SEDE_1).expect(403);
    }
    await a.api.get(RUTA).expect(401);
  });

  it('un choque dice cuál es y un dato malo marca su campo', async () => {
    conRol('recepcion');
    for (const [cambio, estado, codigo] of [
      [{ totalVisto: '1000.00' }, 409, 'reserva.precio_cambio'],
      [{ tipoId: uuid(3) }, 409, 'estadia.sin_precio'],
      [{ huespedId: uuid(999) }, 409, 'reserva.huesped_no_disponible'],
      [{ companiaId: uuid(402) }, 409, 'reserva.compania_no_disponible'],
      [{ personas: 3 }, 400, 'estadia.no_caben'],
    ] as const) {
      expect((await crear(cuerpo(cambio)).expect(estado)).body).toMatchObject({ codigo });
    }
    for (const campo of [
      'reservaId',
      'tipoId',
      'entrada',
      'personas',
      'huespedId',
      'companiaId',
      'totalVisto',
    ]) {
      const r = await crear(cuerpo({ [campo]: 7.5 })).expect(400);
      expect(r.body, campo).toHaveProperty(['campos', campo]);
    }
  });

  it('lo que decide el servidor no se puede mandar', () => {
    for (const extra of ['precio', 'total', 'numero', 'habitacionId', 'sedeId', 'politica']) {
      expect(esquemaCrearReserva.safeParse(cuerpo({ [extra]: '1' })).success).toBe(false);
    }
    for (const totalVisto of ['360000', '-360000.00', '3.6e5', '360000.000', ' 360000.00']) {
      expect(esquemaCrearReserva.safeParse(cuerpo({ totalVisto })).success).toBe(false);
    }
  });

  it('un cursor que no es nuestro: 400', async () => {
    conRol('recepcion');
    const de = (t: string) => Buffer.from(t).toString('base64url');
    for (const cursor of [
      '',
      'x',
      de('0'),
      de('-1'),
      de('99999999999'),
      de('1 OR 1=1'),
      'a'.repeat(65),
    ]) {
      await a.con(a.api.get(`${RUTA}?cursor=${cursor}`), SEDE_1).expect(400);
    }
    const bueno = await a.con(a.api.get(`${RUTA}?cursor=${de('1001')}`), SEDE_1).expect(200);
    expect(bueno.body).toEqual({ reservas: [], siguiente: null });
  });

  it('sigue por donde iba con su cursor; con PIN se ven solo las últimas', async () => {
    conRol('recepcion');
    const una = sede.reservas[0]!;
    for (let i = 0; i < 21; i += 1) {
      const numero = 2000 + i;
      sede.reservas.push({ ...una, reservaId: uuid(numero), numero });
    }
    const numeros = (r: { body: unknown }) =>
      (r.body as { reservas: { numero: number }[] }).reservas.map(({ numero }) => numero);
    const primera = await a.con(a.api.get(RUTA), SEDE_1).expect(200);
    const { siguiente: cursor } = primera.body as { siguiente: string };
    const segunda = await a.con(a.api.get(RUTA).query({ cursor }), SEDE_1).expect(200);
    expect(numeros(primera)).toHaveLength(20);
    expect(numeros(segunda)[0]).toBe(numeros(primera).at(-1)! - 1);

    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    const ultimas = await a.con(a.api.get(RUTA), SEDE_1).expect(200);
    expect(ultimas.body).toEqual({ ...(primera.body as object), siguiente: null });
    const r = await a.con(a.api.get(RUTA).query({ cursor }), SEDE_1).expect(403);
    expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    // Con PIN no se vende para una empresa ni se ve cuál es (#92).
    const deEmpresa = await crear(cuerpo({ companiaId: ANDINOS })).expect(403);
    expect(deEmpresa.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    sede.reservas.push({ ...una, reservaId: uuid(3000), numero: 3000, companiaId: ANDINOS });
    const ver = () => a.con(a.api.get(`${RUTA}/${uuid(3000)}`), SEDE_1).expect(200);
    expect((await ver()).body).toMatchObject({ numero: 3000, compania: null });
    conPin.mockRestore();
    expect((await ver()).body).toMatchObject({ compania: 'Transportes Andinos' });
  });
});
