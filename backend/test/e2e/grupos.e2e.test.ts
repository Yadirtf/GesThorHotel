import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { ConsultarGrupos } from '../../src/modulos/reservas/aplicacion/consultar-grupos';
import { VenderGrupo } from '../../src/modulos/reservas/aplicacion/vender-grupo';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { gruposEnMemoria, pedidoGrupo } from '../unitarias/reservas/grupos-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de grupos sobre HTTP (#93), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const memoria = gruposEnMemoria();

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: VenderGrupo, useValue: memoria.vender },
    { provide: ConsultarGrupos, useValue: memoria.consultar },
  ]);
  app = a.app;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'recepcion' }],
  });
});
afterAll(() => app.close());

const pedir = (metodo: 'get' | 'post', ruta = '', cuerpo?: object) =>
  a.con(a.api[metodo](`/api/v1/grupos${ruta}`), SEDE_1).send(cuerpo);
const { grupoId, entrada, salida, planId, habitaciones: dos } = pedidoGrupo();
const venta = { entrada, salida, planId };

describe('grupos por HTTP', () => {
  it('recepción reserva un grupo, lo lista y lo abre', async () => {
    const creado = await pedir('post', '', pedidoGrupo()).expect(201);
    expect(creado.body).toMatchObject({
      ...{ grupoId, numero: 1, responsable: 'Ana Pérez', total: '720000.00' },
      apartadas: [],
      reservas: [
        {
          numero: 1001,
          tipo: 'Doble',
          huesped: null,
          grupo: { grupoId, responsable: 'Ana Pérez' },
        },
        { numero: 1002 },
      ],
    });
    const lista = await pedir('get').expect(200);
    expect(lista.body).toEqual({
      hayMas: false,
      grupos: [
        {
          ...{ grupoId, numero: 1, responsable: 'Ana Pérez' },
          ...{ habitaciones: 2, apartadas: 0 },
          ...{ entrada: '2027-01-10', salida: '2027-01-12' },
        },
      ],
    });
    const abierto = await pedir('get', `/${grupoId.toUpperCase()}`).expect(200);
    expect(abierto.body).toEqual(creado.body);
    for (const r of [creado, lista, abierto]) {
      expect(r.headers['cache-control']).toContain('no-store');
    }
  });

  it('agrega una habitación más', async () => {
    const habitaciones = [{ reservaId: uuid(803), tipoId: uuid(2), personas: 4 }];
    const cuerpo = { ...venta, habitaciones, totalVisto: '800000.00' };
    const r = await pedir('post', `/${grupoId}/reservas`, cuerpo).expect(201);
    expect((r.body as { reservas: unknown[] }).reservas).toHaveLength(3);
    const ajeno = await pedir('post', `/${uuid(999)}/reservas`, cuerpo).expect(404);
    expect(ajeno.body).toMatchObject({ codigo: 'grupo.no_encontrado' });
    await pedir('get', '/no-es-un-id').expect(404);
  });

  it.each([
    ['una sola habitación', { habitaciones: dos.slice(0, 1) }],
    ['más de 20', { habitaciones: Array.from({ length: 21 }, (_, i) => una(900 + i)) }],
    ['el mismo id dos veces', { habitaciones: [una(900), una(900)] }],
    ['una persona y una empresa', { companiaId: uuid(401) }],
    ['un dato de más', { nombre: 'Matrimonio Pérez' }],
  ])('rechaza %s', async (_, cambios) => {
    await pedir('post', '', { ...pedidoGrupo({ grupoId: uuid(777) }), ...cambios }).expect(400);
  });

  it('sin cupo responde 409 y dice cuántas quedan', async () => {
    const r = await pedir('post', '', {
      ...pedidoGrupo({ grupoId: uuid(778) }),
      habitaciones: [una(910), una(911)],
    }).expect(409);
    expect(r.body).toMatchObject({
      codigo: 'grupo.sin_cupo',
      mensaje: 'De Doble no quedan y pediste 2. No se reservó ninguna',
    });
  });

  it('con PIN solo se abre uno que no ha terminado: ni vender, ni agregar, ni listar', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await pedir('get', `/${grupoId}`).expect(200);
    for (const [metodo, ruta] of [
      ['get', ''],
      ['post', ''],
      ['post', `/${grupoId}/reservas`],
    ] as const) {
      const r = await pedir(metodo, ruta, metodo === 'post' ? {} : undefined).expect(403);
      expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    }
    conPin.mockRestore();
  });
});

function una(n: number) {
  return { reservaId: uuid(n), tipoId: uuid(1), personas: n === 911 ? 1 : 2 };
}
