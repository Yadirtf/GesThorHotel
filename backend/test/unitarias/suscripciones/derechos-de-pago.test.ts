import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { describe, expect, it } from 'vitest';
import { CambiarDerechos } from '../../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { DerechosDePago } from '../../../src/modulos/suscripciones/aplicacion/derechos-de-pago';
import { estadoEn, tramosDe, unir } from '../../../src/modulos/suscripciones/dominio/vigencia';
import { contexto, IDS } from '../../integracion/rls/conexion-como-app';
import { derechosEnMemoria, dia, FUENTE, otorgar } from './derechos-en-memoria';

const enA = contexto(IDS.empresaA, IDS.sedeA1);
const pagado = (pagoRef: string, modulos = ['servicios'], desde = '2026-01-01') => ({
  modulos,
  pagoRef,
  desde: dia(desde),
  venceEn: dia('2026-02-01'),
  catalogoVersion: CATALOGO_VIGENTE.version,
});

function armar(iniciales: ReturnType<typeof otorgar>[] = []) {
  const memoria = derechosEnMemoria(
    () => dia('2026-01-10'),
    iniciales.map((m) => ({ ...m, sedeId: IDS.sedeA1 })),
  );
  // Hoy ya no rige ningún catálogo: solo vale el que se contrató.
  const fuente = { ...FUENTE, vigenteEn: () => undefined };
  return { ...memoria, pago: new DerechosDePago(new CambiarDerechos(memoria.repositorio, fuente)) };
}

describe('lo que enciende un pago', () => {
  it('usa el catálogo contratado, y repetirlo no agrega nada', async () => {
    const a = armar();
    for (let i = 0; i < 2; i++)
      expect(await a.pago.otorgar(enA, pagado('o-1'))).toMatchObject({ ok: true });
    expect(a.movimientos).toHaveLength(1);
    expect(
      await a.pago.otorgar(enA, { ...pagado('o-2'), catalogoVersion: '2020-01-01' }),
    ).toMatchObject({
      error: { codigo: 'derecho.sin_catalogo' },
    });
  });

  it('devolverlo lo corta una vez y deja quieto un regalo', async () => {
    const a = armar([otorgar('mantenimiento', '2026-01-01', '2026-02-01', 'regalo')]);
    await a.pago.otorgar(enA, pagado('o-1', ['servicios', 'mantenimiento']));
    for (let i = 0; i < 2; i++) await a.pago.retirar(enA, 'o-1');
    const cortes = a.movimientos.filter((m) => m.tipo === 'revocar');
    expect(cortes.map((m) => [m.modulo, m.origen])).toEqual([
      ['mantenimiento', 'suscripcion'],
      ['servicios', 'suscripcion'],
    ]);
  });

  it('una devolución solo corta lo suyo, se haya registrado antes o después que el otro pago', async () => {
    const activo = (a: ReturnType<typeof armar>) =>
      estadoEn(unir(tramosDe(a.movimientos, 'servicios')), dia('2026-01-10'));
    for (const orden of [
      ['o-1', 'o-2'],
      ['o-2', 'o-1'],
    ]) {
      const a = armar();
      for (const o of orden) await a.pago.otorgar(enA, pagado(o));
      expect(await a.pago.retirar(enA, 'nunca')).toMatchObject({ valor: [] });
      expect(await a.pago.retirar(enA, 'o-1')).toMatchObject({ valor: [{ pagoRef: 'o-1' }] });
      expect(activo(a)).toBe('activo');
      expect(await a.pago.retirar(enA, 'o-2')).toMatchObject({ valor: [{ pagoRef: 'o-2' }] });
      expect(activo(a)).toBe('solo-lectura');
      // Un aviso atrasado no lo reenciende.
      expect(await a.pago.otorgar(enA, pagado('o-1'))).toMatchObject({ valor: [] });
    }
  });
});
