import { describe, expect, it } from 'vitest';
import { ConsultarCoberturas } from '../../../src/modulos/suscripciones/aplicacion/consultar-coberturas';
import { avisoDe, coberturaDe } from '../../../src/modulos/suscripciones/dominio/cobertura';
import type { Movimiento } from '../../../src/modulos/suscripciones/dominio/movimiento';
import { contexto, IDS } from '../../integracion/rls/conexion-como-app';
import { derechosEnMemoria, dia, otorgar, revocar } from './derechos-en-memoria';

const ver = (m: readonly Movimiento[], fecha = '2026-01-10') =>
  coberturaDe(m, 'servicios', dia(fecha));
const prueba = otorgar('servicios', '2026-01-01', '2026-01-16', 'prueba');

describe('hasta cuándo llega un módulo', () => {
  it('nunca tenido, o solo más adelante: nada', () => {
    expect(ver([])).toBeNull();
    expect(ver([otorgar('servicios', '2026-02-01', null)])).toBeNull();
  });

  it('activo: la fecha y el origen de lo que llega más lejos', () => {
    expect(ver([prueba])).toEqual({
      estado: 'activo',
      origen: 'prueba',
      venceEn: dia('2026-01-16'),
    });
    const regalo = otorgar('servicios', '2026-01-05', '2026-01-20', 'regalo');
    expect(ver([regalo, prueba])).toMatchObject({ origen: 'regalo', venceEn: dia('2026-01-20') });
  });

  it('lo que arranca justo al terminar lo continúa; con un hueco, no', () => {
    const pegada = otorgar('servicios', '2026-01-16', '2026-02-16');
    expect(ver([prueba, pegada])).toMatchObject({
      origen: 'suscripcion',
      venceEn: dia('2026-02-16'),
    });
    const despues = otorgar('servicios', '2026-01-17', null);
    expect(ver([prueba, despues])).toMatchObject({ origen: 'prueba', venceEn: dia('2026-01-16') });
  });

  it('lo pagado sin vencimiento manda; si ambos terminan igual, cuenta como pagado', () => {
    expect(ver([prueba, otorgar('servicios', '2026-01-01', null)])).toEqual({
      estado: 'activo',
      origen: 'suscripcion',
      venceEn: null,
    });
    expect(ver([prueba, otorgar('servicios', '2026-01-01', '2026-01-16')])).toMatchObject({
      origen: 'suscripcion',
    });
  });

  it('terminado o apagado: cuándo fue', () => {
    expect(ver([prueba], '2026-01-20')).toEqual({
      estado: 'solo-lectura',
      origen: 'prueba',
      venceEn: dia('2026-01-16'),
    });
    expect(ver([prueba, revocar('servicios', '2026-01-05', 'prueba')])).toMatchObject({
      estado: 'solo-lectura',
      venceEn: dia('2026-01-05'),
    });
  });
});

describe('cuándo se avisa', () => {
  const vence = dia('2026-01-16');
  const en = (ahora: Date, origen: Movimiento['origen'] = 'prueba') =>
    avisoDe({ estado: 'activo', origen, venceEn: vence }, ahora);
  const mover = (ms: number, desde = vence) => new Date(desde.getTime() + ms);

  it('desde 7 días antes y hasta 15 después, con bordes exactos', () => {
    expect(en(mover(-1, dia('2026-01-09')))).toBeNull();
    expect(en(dia('2026-01-09'))).toBe('por-vencer');
    expect(en(mover(-1))).toBe('por-vencer');
    expect(en(vence)).toBe('vencido');
    expect(en(mover(-1, dia('2026-01-31')))).toBe('vencido');
    expect(en(dia('2026-01-31'))).toBeNull();
  });

  it('lo pagado y lo que no vence no se avisan', () => {
    expect(en(dia('2026-01-15'), 'suscripcion')).toBeNull();
    expect(avisoDe({ estado: 'activo', origen: 'regalo', venceEn: null }, vence)).toBeNull();
  });

  it('reúne las sedes del contexto, primero lo que termina antes', async () => {
    const de = (sedeId: string, m: Movimiento) => ({ ...m, sedeId });
    const { repositorio } = derechosEnMemoria(
      () => dia('2026-01-14'),
      [
        de(IDS.sedeA1, prueba),
        de(IDS.sedeA2, otorgar('servicios', '2026-01-01', '2026-01-13', 'regalo')),
        de(IDS.sedeA2, otorgar('mantenimiento', '2026-01-01', null)),
        de(IDS.sedeB1, prueba),
      ],
    );
    const casos = new ConsultarCoberturas(repositorio, { ahora: () => dia('2026-01-14') }, [
      'servicios',
      'mantenimiento',
    ]);
    const enA = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1, IDS.sedeA2]);
    expect((await casos.avisos(enA)).map((a) => [a.sedeId, a.modulo, a.tipo])).toEqual([
      [IDS.sedeA2, 'servicios', 'vencido'],
      [IDS.sedeA1, 'servicios', 'por-vencer'],
    ]);
    expect(await casos.ejecutar(enA)).toHaveLength(3);
  });
});
