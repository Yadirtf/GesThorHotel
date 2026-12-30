import { describe, expect, it } from 'vitest';
import { CambiarDerechos } from '../../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { RetirarCortesia } from '../../../src/modulos/suscripciones/aplicacion/retirar-cortesia';
import type { Movimiento } from '../../../src/modulos/suscripciones/dominio/movimiento';
import { validarRetiro } from '../../../src/modulos/suscripciones/dominio/retirar-cortesia';
import { contexto, IDS } from '../../integracion/rls/conexion-como-app';
import {
  CATALOGO_ABIERTO,
  derechosEnMemoria,
  dia,
  FUENTE,
  otorgar,
  revocar,
} from './derechos-en-memoria';

const ahora = dia('2026-01-10');
const SIN_DEPENDENCIAS = { ...CATALOGO_ABIERTO, dependenciasDe: () => [] };
const prueba = (modulo = 'servicios', vence = '2026-01-20') =>
  otorgar(modulo, '2026-01-05', vence, 'prueba');
const regalo = (modulo = 'servicios', vence = '2026-01-20') =>
  otorgar(modulo, '2026-01-05', vence, 'regalo');

/** Los orígenes que corta, o el código del rechazo. Cada módulo va con el vencimiento que se vio. */
function retirar(
  movimientos: readonly Movimiento[],
  vistos: Readonly<Record<string, string>> = { servicios: '2026-01-20' },
  { motivo = 'Terminó la feria', versiones = [CATALOGO_ABIERTO] } = {},
) {
  const modulos = Object.entries(vistos).map(([modulo, v]) => ({ modulo, venceEn: dia(v) }));
  const r = validarRetiro({ modulos, motivo }, { movimientos, ahora }, versiones);
  return r.ok ? r.valor.map((m) => `${m.modulo} ${m.origen}`) : r.error.codigo;
}

describe('retirar pruebas y regalos (#112)', () => {
  it('corta la prueba y el regalo vivos; lo vencido, no', () => {
    expect(retirar([prueba()])).toEqual(['servicios prueba']);
    expect(retirar([prueba(), regalo()])).toEqual(['servicios prueba', 'servicios regalo']);
    expect(retirar([prueba('servicios', '2026-01-08'), regalo()])).toEqual(['servicios regalo']);
    expect(retirar([prueba('servicios', '2026-01-08')])).toEqual([]);
  });

  it('repetirlo no hace nada, ni aunque el módulo esté también pagado', () => {
    const retirada = [prueba(), revocar('servicios', '2026-01-09', 'prueba')];
    expect(retirar(retirada)).toEqual([]);
    expect(retirar([otorgar('servicios', '2026-01-01', '2026-01-15'), ...retirada])).toEqual([]);
  });

  it('lo pagado no se toca', () => {
    const retirada = [prueba(), revocar('servicios', '2026-01-09', 'prueba')];
    const pagado = otorgar('servicios', '2026-01-09', '2026-02-01');
    expect(retirar([...retirada, pagado], { servicios: '2026-02-01' })).toBe('derecho.pagado');
    // Una prueba que un pago ya hecho continúa: cortarla dejaría un hueco antes de lo pagado.
    expect(
      retirar([prueba(), otorgar('servicios', '2026-01-20', '2026-02-20')], {
        servicios: '2026-02-20',
      }),
    ).toBe('derecho.pagado');
    expect(retirar([otorgar('servicios', '2026-01-01', null)])).toBe('derecho.pagado');
    expect(retirar([otorgar('servicios', '2026-03-01', null)])).toBe('derecho.pagado');
    // Pagado hasta después del regalo: quitar el regalo no cambiaría nada.
    expect(retirar([regalo(), otorgar('servicios', '2026-01-01', '2026-02-01')])).toBe(
      'derecho.pagado',
    );
  });

  it('un regalo que alarga lo pagado se retira solo', () => {
    const pagado = otorgar('servicios', '2026-01-01', '2026-01-15');
    expect(retirar([pagado, regalo()])).toEqual(['servicios regalo']);
  });

  it('si el vencimiento no es el que se vio, no corta nada', () => {
    expect(retirar([prueba()], { servicios: '2026-01-19' })).toBe('derecho.cambio_entretanto');
    expect(retirar([prueba(), regalo('servicios', '2026-01-30')])).toBe(
      'derecho.cambio_entretanto',
    );
    const [visto, viejo] = [dia('2026-01-20'), dia('2026-01-12')].map((venceEn) => ({
      modulo: 'servicios',
      venceEn,
    }));
    const r = validarRetiro(
      { modulos: [visto!, viejo!], motivo: 'Dos veces' },
      { movimientos: [prueba()], ahora },
      [CATALOGO_ABIERTO],
    );
    expect(r).toMatchObject({ error: { codigo: 'derecho.cambio_entretanto' } });
  });

  it('no deja encendido un módulo sin lo que necesita, salvo que se retiren juntos', () => {
    const juntos = [prueba(), prueba('lavanderia')];
    const vistos = { servicios: '2026-01-20', lavanderia: '2026-01-20' };
    expect(retirar(juntos)).toBe('derecho.dependiente_activo');
    expect(retirar(juntos, vistos)).toEqual(['servicios prueba', 'lavanderia prueba']);
    expect(retirar(juntos, { lavanderia: '2026-01-20' })).toEqual(['lavanderia prueba']);
    for (const versiones of [
      [CATALOGO_ABIERTO, SIN_DEPENDENCIAS],
      [SIN_DEPENDENCIAS, CATALOGO_ABIERTO],
    ])
      expect(retirar(juntos, undefined, { versiones })).toBe('derecho.dependiente_activo');
  });

  it('si lo pagado cubre al que depende, el regalo sí se puede retirar', () => {
    const lavanderia = otorgar('lavanderia', '2026-01-01', '2026-01-15');
    const pagado = otorgar('servicios', '2026-01-01', '2026-01-15');
    expect(retirar([pagado, lavanderia, regalo()])).toEqual(['servicios regalo']);
    const despues = otorgar('lavanderia', '2026-01-16', '2026-01-18');
    expect(retirar([pagado, despues, regalo()])).toBe('derecho.dependiente_activo');
    expect(retirar([prueba(), otorgar('lavanderia', '2026-01-01', '2026-01-09')])).toEqual([
      'servicios prueba',
    ]);
  });

  it('rechaza sin módulos, el núcleo, sin motivo y lo que nunca se tuvo', () => {
    expect(retirar([prueba()], {})).toBe('derecho.sin_modulos');
    expect(retirar([prueba()], { nucleo: '2026-01-20' })).toBe('derecho.nucleo_implicito');
    for (const motivo of ['', '  ', 'x'.repeat(501), 'a\0b'])
      expect(retirar([prueba()], undefined, { motivo })).toBe('derecho.motivo_invalido');
    expect(retirar([])).toBe('derecho.sin_derecho');
    const uno = { servicios: '2026-01-20', mantenimiento: '2026-01-20' };
    expect(retirar([prueba()], uno)).toBe('derecho.sin_derecho');
  });

  it('retira aunque el módulo ya no esté en ningún catálogo', () => {
    expect(retirar([prueba()], undefined, { versiones: [] })).toEqual(['servicios prueba']);
  });

  it('guarda el motivo en la bitácora y no en el evento', async () => {
    const memoria = derechosEnMemoria(() => ahora, [{ ...prueba(), sedeId: IDS.sedeA1 }]);
    const caso = new RetirarCortesia(new CambiarDerechos(memoria.repositorio, FUENTE));
    const modulos = [{ modulo: 'servicios', venceEn: dia('2026-01-20') }];
    await caso.ejecutar(contexto(IDS.empresaA, IDS.sedeA1), { modulos, motivo: ' No siguió ' });
    expect(memoria.movimientos.at(-1)).toMatchObject({
      tipo: 'revocar',
      origen: 'prueba',
      motivo: 'No siguió',
      pagoRef: null,
    });
    expect(memoria.eventos).toMatchObject([
      { tipo: 'suscripciones.modulo-apagado', carga: { modulo: 'servicios', origen: 'prueba' } },
    ]);
    expect(JSON.stringify(memoria.eventos)).not.toContain('siguió');
  });
});
