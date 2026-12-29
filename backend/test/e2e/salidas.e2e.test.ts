import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { CerrarEstadia } from '../../src/modulos/folios/aplicacion/cerrar-estadia';
import { ReabrirEstadia } from '../../src/modulos/folios/aplicacion/reabrir-estadia';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cuentaDe, foliosEnMemoria, RESERVA } from '../unitarias/folios/folios-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** El check-out por HTTP (#102). */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const debiendo = cuentaDe(sumarDias(hoy, -3), { llego: true });
const f = foliosEnMemoria(debiendo, new Date().toISOString());
const conRol = (rol: RolSede) =>
  a.darAccesos({
    ...{ miembroId: MIEMBRO, esDueno: false },
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const RUTA = `/api/v1/reservas/${RESERVA}/salida`;
const salir = (cuerpo: object = { salidaId: uuid(1) }, ruta = RUTA) =>
  a.con(a.api.put(ruta), SEDE_1).send(cuerpo);
const volver = (cambio: object = {}) =>
  a
    .con(a.api.post(`${RUTA}/deshacer`), SEDE_1)
    .send({ salidaId: uuid(1), motivo: 'falta-un-consumo', ...cambio });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: CerrarEstadia, useValue: f.cerrar },
    { provide: ReabrirEstadia, useValue: f.reabrir },
  ]);
  app = a.app;
});
beforeEach(() => {
  f.estado.cuenta = { ...debiendo, noches: [] };
  conRol('recepcion');
});
afterAll(() => app.close());

describe('check-out por HTTP', () => {
  it('recepción lo hace y lo deshace; la cuenta dice cuándo se fue', async () => {
    const r = await salir().expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      ...{ saldo: '0.00', admiteConsumos: false, cierre: { salidaId: uuid(1) } },
    });
    expect((await volver().expect(200)).body).toMatchObject({ cierre: null });
    expect((await salir().expect(409)).body).toMatchObject({ codigo: 'salida.deshecha' });
  });

  it('debiendo, 409; otra reserva, 404', async () => {
    f.estado.cuenta = debiendo;
    const otro = { salidaId: uuid(2) };
    expect((await salir(otro).expect(409)).body).toMatchObject({
      codigo: 'salida.saldo_pendiente',
    });
    await salir(otro, `/api/v1/reservas/${uuid(9)}/salida`).expect(404);
    await salir(otro, '/api/v1/reservas/x/salida').expect(404);
  });

  it('no acepta nada de más ni un motivo escrito', async () => {
    const malos = [{}, { salidaId: 'x' }, { salidaId: uuid(3), forzar: true }];
    for (const cuerpo of malos) await salir(cuerpo).expect(400);
    for (const cambio of [{ motivo: 'porque sí' }, { motivo: undefined }, { saldo: '0.00' }]) {
      await volver(cambio).expect(400);
    }
  });

  it.each(['camarera', 'contador'] as const)('%s no puede', async (rol) => {
    conRol(rol);
    await salir({ salidaId: uuid(4) }).expect(403);
    await volver().expect(403);
  });

  it('con PIN sale, y deshacerlo pide la contraseña', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await salir({ salidaId: uuid(5) }).expect(200);
    await volver({ salidaId: uuid(5) }).expect(403);
    conPin.mockRestore();
  });
});
