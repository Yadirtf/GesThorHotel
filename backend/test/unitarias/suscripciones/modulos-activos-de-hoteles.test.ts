import { describe, expect, it } from 'vitest';
import { ModulosActivosDeHoteles } from '../../../src/modulos/suscripciones/aplicacion/modulos-activos-de-hoteles';
import type { MovimientoDeHotel } from '../../../src/modulos/suscripciones/aplicacion/puertos/lector-derechos-de-hoteles';
import { coberturaDe } from '../../../src/modulos/suscripciones/dominio/cobertura';
import type { Movimiento } from '../../../src/modulos/suscripciones/dominio/movimiento';
import { dia, otorgar, revocar } from './derechos-en-memoria';

const SESION = { cuentaId: 'cuenta', empresaId: 'empresa', sesionId: 'sesion' };
const AHORA = dia('2026-12-30');
const en = (hotelId: string, sedeId: string, m: Movimiento): MovimientoDeHotel => ({
  ...m,
  hotelId,
  sedeId,
});
const activos = (movimientos: readonly MovimientoDeHotel[], hoteles = ['A', 'B']) =>
  new ModulosActivosDeHoteles(
    { leer: () => Promise.resolve(movimientos) },
    { ahora: () => AHORA },
    ['servicios', 'lavanderia'],
  ).ejecutar(SESION, hoteles);

describe('módulos activos de varios hoteles (#112)', () => {
  it('no mezcla hoteles ni sedes, y deja fuera lo vencido y lo cortado', async () => {
    const r = await activos([
      en('A', 'a1', otorgar('servicios', '2026-12-01', '2027-01-15', 'regalo')),
      en('B', 'b1', otorgar('servicios', '2026-12-01', '2026-12-30', 'prueba')),
      en('A', 'a2', otorgar('servicios', '2026-12-01', null)),
      en('A', 'a2', revocar('servicios', '2026-12-10')),
      en('B', 'b1', otorgar('lavanderia', '2026-12-01', '2027-01-22')),
    ]);
    if (r === 'sin-permiso') throw new Error('sin permiso');
    expect(r.get('A')).toMatchObject([{ sedeId: 'a1', modulo: 'servicios', origen: 'regalo' }]);
    expect(r.get('B')).toMatchObject([{ sedeId: 'b1', modulo: 'lavanderia' }]);
  });

  it('sin permiso no inventa que no hay módulos', async () => {
    const caso = new ModulosActivosDeHoteles(
      { leer: () => Promise.resolve('sin-permiso') },
      { ahora: () => AHORA },
      [],
    );
    expect(await caso.ejecutar(SESION, ['A'])).toBe('sin-permiso');
  });

  /** Generador con semilla: si falla, falla siempre igual. */
  function azar(semilla: number) {
    let s = semilla;
    return (tope: number) => {
      s = (Math.imul(s, 1_103_515_245) + 12_345) & 0x7fffffff;
      return (s >>> 8) % tope;
    };
  }

  it('lo vencido que la base no manda (0065) nunca cambia lo que está activo', () => {
    const n = azar(112);
    const DIA = 86_400_000;
    let conAlgo = 0;
    for (let i = 0; i < 20_000; i += 1) {
      const bitacora: Movimiento[] = Array.from({ length: 1 + n(7) }, () => {
        const origen = (['suscripcion', 'prueba', 'regalo'] as const)[n(3)]!;
        const pagoRef = origen === 'suscripcion' ? `p${n(3)}` : null;
        const desde = new Date(AHORA.getTime() + (n(80) - 60) * DIA);
        const corta = n(4) === 0;
        const venceEn =
          corta || (pagoRef !== null && n(5) === 0)
            ? null
            : new Date(desde.getTime() + (1 + n(40)) * DIA);
        return {
          modulo: 'servicios',
          tipo: corta ? 'revocar' : 'otorgar',
          origen,
          desde,
          venceEn,
          pagoRef: corta && n(2) === 0 ? null : pagoRef,
          solicitudId: null,
        };
      });
      // La regla de derechos_para_operador (0065); que la base la aplique se prueba en integración.
      const enviados = bitacora.filter(
        (m) =>
          m.tipo === 'revocar' || m.venceEn === null || m.venceEn.getTime() > AHORA.getTime() - DIA,
      );
      const activa = (ms: readonly Movimiento[]) => {
        const c = coberturaDe(ms, 'servicios', AHORA);
        return c?.estado === 'activo' ? c : null;
      };
      const completa = activa(bitacora);
      if (completa) conAlgo += 1;
      expect(activa(enviados)).toEqual(completa);
    }
    expect(conAlgo).toBeGreaterThan(5_000);
  });
});
