import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { VERIFICADOR_OPERADOR } from '../../src/compartido/aplicacion/puertos/verificador-operador';
import {
  CONTEO_PASOS,
  type ConteoPasos,
} from '../../src/modulos/conversion/aplicacion/puertos/conteo-pasos';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Los pasos del armador por HTTP (#83, ADR-0022): cualquiera suma, solo el operador los ve. */
const TOTALES = {
  'armador-abierto': 120,
  'armador-precio': 48,
  'armador-cuenta': 12,
  'armador-whatsapp': 5,
  'cuenta-creada': 9,
};
const conteo = {
  sumar: vi.fn<ConteoPasos['sumar']>(() => Promise.resolve(true)),
  totales: vi.fn<ConteoPasos['totales']>(() => Promise.resolve(TOTALES)),
};
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
let operador = true;

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: CONTEO_PASOS, useValue: conteo },
    { provide: VERIFICADOR_OPERADOR, useValue: { esOperador: () => Promise.resolve(operador) } },
  ]);
  app = a.app;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }],
  });
});
afterAll(() => app.close());

const sumar = (cuerpo: object) => a.api.post('/api/v1/conversion/pasos').send(cuerpo);
const ver = (consulta: string) => a.con(a.api.get(`/api/v1/consola/conversion${consulta}`));

describe('los pasos del armador por HTTP', () => {
  it('se suma sin cuenta y no se cuenta nada más que el paso', async () => {
    await sumar({ paso: 'armador-abierto' }).expect(204, {});
    expect(conteo.sumar.mock.calls).toEqual([['armador-abierto']]);
    for (const malo of [
      {},
      { paso: 'otro' },
      { paso: ['armador-abierto'] },
      { paso: 'armador-abierto', correo: 'ana@hotel.co' },
    ]) {
      await sumar(malo).expect(400);
    }
    expect(conteo.sumar).toHaveBeenCalledTimes(1);
  });

  it('el operador ve los totales del periodo', async () => {
    const r = await ver('?dias=7').expect(200, TOTALES);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(conteo.totales.mock.calls[0]?.[1]).toBe(7);
    for (const mala of ['', '?dias=8', '?dias=7&dias=30', '?dias=7&hotel=1']) {
      await ver(mala).expect(400);
    }
  });

  it('nadie más los ve, tampoco si deja de ser operador a mitad de la petición', async () => {
    await a.api.get('/api/v1/consola/conversion?dias=7').expect(401);
    conteo.totales.mockResolvedValueOnce('sin-permiso');
    expect((await ver('?dias=7').expect(403)).body).toMatchObject({
      codigo: 'consola.solo_operador',
    });
    operador = false;
    await ver('?dias=7').expect(403);
  });

  it('una sola red no puede sumar sin parar', async () => {
    const estados: number[] = [];
    for (let i = 0; i < 25; i++) estados.push((await sumar({ paso: 'armador-abierto' })).status);
    expect(estados).toContain(429);
  });
});
