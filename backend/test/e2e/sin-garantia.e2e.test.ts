import type { INestApplication } from '@nestjs/common';
import { Dinero } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ConsultarSinGarantia } from '../../src/modulos/folios/aplicacion/consultar-sin-garantia';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** A quién le falta el anticipo, por HTTP (#94). */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const vista = {
  ...{ reservaId: uuid(1), numero: 1001, entrada: '2027-01-10', salida: '2027-01-12' },
  ...{ personas: 2, tipo: 'Doble', huesped: 'Ana Pérez', compania: 'Andinos', plan: null },
  grupo: { grupoId: uuid(7), numero: 3, responsable: 'Andinos', deCompania: true },
  ...{ total: Dinero.dePesos(240_000n), cancelacion: null, cancelable: ['hotel'] },
};
const conRol = (rol: RolSede) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const ver = () => a.con(a.api.get('/api/v1/folios/sin-garantia'), SEDE_1);

beforeAll(async () => {
  const ejecutar = () => Promise.resolve({ reservas: [vista], hayMas: false });
  a = await armarAutorizacion([], () => [
    { provide: ConsultarSinGarantia, useValue: { ejecutar } },
  ]);
  app = a.app;
});
afterAll(() => app.close());

describe('las reservas sin garantía por HTTP', () => {
  it('trae lo justo para pedir el anticipo, sin guardarse en el navegador', async () => {
    conRol('recepcion');
    const r = await ver().expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toEqual({
      reservas: [
        {
          ...{ reservaId: uuid(1), numero: 1001, entrada: '2027-01-10', salida: '2027-01-12' },
          ...{ huesped: 'Ana Pérez', total: '240000.00' },
          grupo: { grupoId: uuid(7), numero: 3, responsable: 'Andinos' },
        },
      ],
      hayMas: false,
    });
  });

  it.each(['ama-de-llaves', 'mantenimiento', 'contador'] as const)('%s no entra', async (rol) => {
    conRol(rol);
    await ver().expect(403);
  });

  it('con PIN no se ve: son los nombres de todo lo que viene', async () => {
    conRol('recepcion');
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await ver().expect(403);
    conPin.mockRestore();
  });
});
