import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CambiarDerechos } from '../../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { validarApagar } from '../../../src/modulos/suscripciones/dominio/apagar';
import {
  type PeticionEncender,
  validarEncender,
} from '../../../src/modulos/suscripciones/dominio/encender';
import type { Movimiento } from '../../../src/modulos/suscripciones/dominio/movimiento';
import {
  cubren,
  estadoEn,
  tramosDe,
  unir,
} from '../../../src/modulos/suscripciones/dominio/vigencia';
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
const pago = (modulo: string, desde: string, vence: string | null, pagoRef = 'wompi-1') =>
  ({
    modulos: [modulo],
    origen: 'suscripcion',
    pagoRef,
    desde: dia(desde),
    venceEn: vence === null ? null : dia(vence),
  }) as const;
const regalo = (dias: number, motivo = 'Feria') =>
  ({ modulos: ['servicios'], origen: 'regalo', motivo, dias, solicitudId: randomUUID() }) as const;
const encender = (
  peticion: PeticionEncender,
  movimientos: readonly Movimiento[] = [],
  catalogo: typeof CATALOGO_ABIERTO | undefined = CATALOGO_ABIERTO,
) => {
  const r = validarEncender(peticion, { movimientos, ahora }, catalogo);
  return r.ok ? r.valor.length : r.error.codigo;
};
const apagar = (
  modulos: string[],
  movimientos: readonly Movimiento[],
  versiones = [CATALOGO_ABIERTO],
  motivo = 'Retiro',
) => validarApagar({ modulos, motivo }, { movimientos, ahora }, versiones);
const cortes = (...args: Parameters<typeof apagar>) => {
  const r = apagar(...args);
  return r.ok ? r.valor.length : r.error.codigo;
};

describe('bordes de la vigencia', () => {
  const estado = (m: readonly Movimiento[], fecha: string) =>
    estadoEn(unir(tramosDe(m, 'servicios')), dia(fecha));

  it('revocar en el mismo instante en que empezaba: nunca se tuvo', () => {
    const m = [otorgar('servicios', '2026-02-01', null), revocar('servicios', '2026-02-01')];
    expect(estado(m, '2026-02-02')).toBe('sin-contratar');
  });

  it('un corte posterior al vencimiento no alarga el tramo vencido', () => {
    const m = [
      otorgar('servicios', '2026-01-01', '2026-02-01'),
      revocar('servicios', '2026-03-01'),
    ];
    expect(estado(m, '2026-02-15')).toBe('solo-lectura');
  });

  it('un tramo corto dentro de uno largo no recorta lo cubierto', () => {
    const tramos = [
      { desde: 0, hasta: 6 },
      { desde: 1, hasta: 3 },
      { desde: 6, hasta: 10 },
    ];
    expect(cubren(tramos, { desde: 0, hasta: 9 })).toBe(true);
  });
});

describe('bordes de encender', () => {
  it('el mismo pago con otro inicio es un conflicto; en otro módulo, no', () => {
    const previos = [{ ...otorgar('servicios', '2026-01-01', '2026-02-01'), pagoRef: 'wompi-1' }];
    expect(encender(pago('servicios', '2026-01-02', '2026-02-01'), previos)).toBe(
      'derecho.pago_en_conflicto',
    );
    expect(encender(pago('mantenimiento', '2026-01-01', '2026-02-01'), previos)).toBe(1);
  });

  it('un reintento ya cumplido responde bien aunque no haya catálogo vigente', () => {
    const previos = [{ ...otorgar('servicios', '2026-01-01', null), pagoRef: 'wompi-1' }];
    const r = validarEncender(
      pago('servicios', '2026-01-01', null),
      { movimientos: previos, ahora },
      undefined,
    );
    expect(r).toMatchObject({ ok: true, valor: [] });
  });

  it('un pago que vence en el instante en que empieza no es válido', () => {
    expect(encender(pago('servicios', '2026-02-01', '2026-02-01'))).toBe(
      'derecho.vigencia_invalida',
    );
  });

  it('un módulo pagado a futuro solo exige su dependencia desde que empieza', () => {
    const previos = [otorgar('servicios', '2026-03-01', '2026-04-01')];
    expect(encender(pago('lavanderia', '2026-03-01', '2026-04-01'), previos)).toBe(1);
  });

  it('los topes son inclusivos: pago de 100, motivo de 500 y regalo de 30 días justos', () => {
    expect(encender(pago('servicios', '2026-01-01', null, 'x'.repeat(100)))).toBe(1);
    expect(encender(regalo(10, 'x'.repeat(500)))).toBe(1);
    expect(encender(regalo(10, 'x'.repeat(501)))).toBe('derecho.motivo_invalido');
    expect(encender(regalo(30))).toBe(1);
  });

  it.each([
    ['2026-01-10T04:59:59.999Z', '2026-01-09'],
    ['2026-01-10T05:00:00.000Z', '2026-01-10'],
  ])('a las %s rige el catálogo del %s en Colombia', async (instante, esperada) => {
    const fechas: string[] = [];
    const vigenteEn = (fecha: string) => {
      fechas.push(fecha);
      return undefined;
    };
    const { repositorio } = derechosEnMemoria(() => new Date(instante));
    const casos = new CambiarDerechos(repositorio, { ...FUENTE, vigenteEn });
    await casos.encender(contexto(IDS.empresaA, IDS.sedeA1), pago('servicios', '2026-01-01', null));
    expect(fechas).toEqual([esperada]);
  });
});

describe('bordes de apagar', () => {
  it('un módulo repetido se corta una vez y el motivo se guarda sin espacios sobrantes', () => {
    const r = apagar(
      ['servicios', 'servicios'],
      [otorgar('servicios', '2026-01-01', null)],
      [CATALOGO_ABIERTO],
      '  Retiro ',
    );
    expect(r.ok && r.valor.map((m) => m.motivo)).toEqual(['Retiro']);
    const enBlanco = cortes(['servicios'], [otorgar('servicios', '2026-01-01', null)], [], '  ');
    expect(enBlanco).toBe('derecho.motivo_invalido');
  });

  it('si uno de los módulos nunca se tuvo, no apaga ninguno', () => {
    const m = [otorgar('servicios', '2026-01-01', null)];
    expect(cortes(['servicios', 'mantenimiento'], m)).toBe('derecho.sin_derecho');
  });

  it('también corta lo pagado a futuro', () => {
    expect(cortes(['servicios'], [otorgar('servicios', '2026-03-01', null)])).toBe(1);
  });

  it('un dependiente pagado a futuro impide apagar lo que va a necesitar', () => {
    const m = [
      otorgar('servicios', '2026-01-01', null),
      otorgar('lavanderia', '2026-03-01', '2026-04-01'),
    ];
    expect(cortes(['servicios'], m)).toBe('derecho.dependiente_activo');
  });

  it('mira las dependencias de todas las versiones, sin importar cuál la declara', () => {
    const m = [otorgar('servicios', '2026-01-01', null), otorgar('lavanderia', '2026-01-01', null)];
    for (const versiones of [
      [CATALOGO_ABIERTO, SIN_DEPENDENCIAS],
      [SIN_DEPENDENCIAS, CATALOGO_ABIERTO],
    ]) {
      expect(cortes(['servicios'], m, versiones)).toBe('derecho.dependiente_activo');
    }
  });

  it('repetir sobre lo ya apagado no falla aunque un dependiente siga vivo', () => {
    const m = [
      otorgar('servicios', '2025-12-01', '2026-01-01'),
      otorgar('lavanderia', '2026-01-01', null),
    ];
    expect(cortes(['servicios'], m)).toBe(0);
  });
});
