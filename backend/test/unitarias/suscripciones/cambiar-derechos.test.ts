import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { describe, expect, it } from 'vitest';
import { CambiarDerechos } from '../../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import type { FuenteCatalogo } from '../../../src/modulos/suscripciones/aplicacion/puertos/escritor-derechos';
import type { PeticionEncender } from '../../../src/modulos/suscripciones/dominio/encender';
import { contexto, IDS } from '../../integracion/rls/conexion-como-app';
import { derechosEnMemoria, dia, FUENTE } from './derechos-en-memoria';

const enA = contexto(IDS.empresaA, IDS.sedeA1);
const pago = (modulos: string[], pagoRef = 'wompi-1', venceEn: Date | null = dia('2026-02-01')) =>
  ({ modulos, origen: 'suscripcion', pagoRef, desde: dia('2026-01-01'), venceEn }) as const;
const regalo = (modulos: string[], venceEn = dia('2026-01-20'), motivo = 'Feria hotelera') =>
  ({ modulos, origen: 'regalo', motivo, venceEn }) as const;

function armar(fuente: FuenteCatalogo = FUENTE) {
  let ahora = dia('2026-01-10');
  const memoria = derechosEnMemoria(() => ahora);
  const casos = new CambiarDerechos(memoria.repositorio, fuente);
  const codigo = async (p: ReturnType<typeof casos.encender>) => {
    const r = await p;
    return r.ok ? r.valor.length : r.error.codigo;
  };
  return {
    ...memoria,
    irA: (fecha: string) => (ahora = dia(fecha)),
    encender: (p: PeticionEncender) => codigo(casos.encender(enA, p)),
    apagar: (modulos: string[], motivo = 'El hotel lo pidió') =>
      codigo(casos.apagar(enA, { modulos, motivo })),
  };
}

describe('encender módulos', () => {
  it('un pago enciende un módulo con su dependencia y deja un evento por módulo, sin el motivo', async () => {
    const a = armar();
    expect(await a.encender(pago(['lavanderia', 'servicios', 'servicios']))).toBe(2);
    expect(a.eventos.map((e) => e.tipo)).toEqual(Array(2).fill('suscripciones.modulo-encendido'));
    expect(await a.encender(regalo(['mantenimiento']))).toBe(1);
    expect(JSON.stringify(a.eventos)).not.toContain('Feria');
    expect(a.movimientos.at(-1)).toMatchObject({ motivo: 'Feria hotelera', pagoRef: null });
  });

  it('el mismo pago repetido no otorga otra vez, ni siquiera después de apagar', async () => {
    const a = armar();
    await a.encender(pago(['servicios']));
    expect(await a.encender(pago(['servicios']))).toBe(0);
    await a.apagar(['servicios']);
    expect(await a.encender(pago(['servicios']))).toBe(0);
    expect(await a.encender(pago(['servicios'], 'wompi-1', null))).toBe(
      'derecho.pago_en_conflicto',
    );
    expect(a.movimientos).toHaveLength(2);
  });

  it('un pago nuevo siempre se registra: es una renovación', async () => {
    const a = armar();
    await a.encender(pago(['servicios']));
    expect(await a.encender(pago(['servicios'], 'wompi-2'))).toBe(1);
  });

  it('un regalo que ya cubre el tiempo pedido no se repite', async () => {
    const a = armar();
    expect(await a.encender(regalo(['mantenimiento']))).toBe(1);
    expect(await a.encender(regalo(['mantenimiento'], dia('2026-01-15')))).toBe(0);
    expect(await a.encender(regalo(['mantenimiento'], dia('2026-01-25')))).toBe(1);
  });

  it('la dependencia debe cubrir todo el tiempo, sin contar lo que ya pasó', async () => {
    const a = armar();
    expect(await a.encender(pago(['lavanderia']))).toBe('derecho.dependencia_faltante');
    await a.encender(regalo(['servicios'], dia('2026-01-20')));
    expect(await a.encender(pago(['lavanderia']))).toBe('derecho.dependencia_faltante');
    await a.encender(regalo(['servicios'], dia('2026-02-01')));
    expect(await a.encender(pago(['lavanderia']))).toBe(1);
  });

  it.each<[string, PeticionEncender, string]>([
    ['sin módulos', pago([]), 'derecho.sin_modulos'],
    ['el núcleo', pago(['nucleo']), 'derecho.nucleo_implicito'],
    ['un código inventado', pago(['casino']), 'derecho.modulo_desconocido'],
    ['pago sin referencia', pago(['servicios'], '  '), 'derecho.pago_invalido'],
    ['pago con referencia enorme', pago(['servicios'], 'x'.repeat(101)), 'derecho.pago_invalido'],
    [
      'vence antes de empezar',
      pago(['servicios'], 'p', dia('2025-12-31')),
      'derecho.vigencia_invalida',
    ],
    ['fecha inválida', pago(['servicios'], 'p', new Date('x')), 'derecho.vigencia_invalida'],
    ['regalo ya vencido', regalo(['servicios'], dia('2026-01-10')), 'derecho.vigencia_invalida'],
    [
      'regalo de más de 30 días',
      regalo(['servicios'], dia('2026-02-10')),
      'derecho.vigencia_invalida',
    ],
    ['regalo sin motivo', regalo(['servicios'], dia('2026-01-20'), ' '), 'derecho.motivo_invalido'],
  ])('rechaza %s sin guardar nada', async (_caso, peticion, esperado) => {
    const a = armar();
    expect(await a.encender(peticion)).toBe(esperado);
    expect([a.movimientos, a.eventos]).toEqual([[], []]);
  });

  it('con el catálogo real solo enciende lo que está a la venta; sin catálogo falla cerrado', async () => {
    const real = armar({ vigenteEn: () => CATALOGO_VIGENTE, versiones: [CATALOGO_VIGENTE] });
    expect(await real.encender(pago(['servicios']))).toBe('derecho.modulo_no_disponible');
    // Hoy la app solo trae el núcleo: ningún opcional se puede encender (ADR-0020).
    expect(await real.encender(pago(['facturacion-electronica']))).toBe(
      'derecho.modulo_no_disponible',
    );
    const sin = armar({ vigenteEn: () => undefined, versiones: [] });
    expect(await sin.encender(pago(['servicios']))).toBe('derecho.sin_catalogo');
  });

  it('elige el catálogo por la fecha de Colombia, no la UTC', async () => {
    const fechas: string[] = [];
    const vigenteEn = (fecha: string) => {
      fechas.push(fecha);
      return undefined;
    };
    await armar({ vigenteEn, versiones: [] }).encender(pago(['servicios']));
    expect(fechas).toEqual(['2026-01-09']);
  });
});

describe('apagar módulos', () => {
  it('corta cada origen vivo; repetir no cambia nada', async () => {
    const a = armar();
    await a.encender(pago(['servicios']));
    await a.encender(regalo(['servicios']));
    expect(await a.apagar(['servicios'])).toBe(2);
    expect(await a.apagar(['servicios'])).toBe(0);
    expect(a.eventos.filter((e) => e.tipo === 'suscripciones.modulo-apagado')).toHaveLength(2);
  });

  it('no deja un módulo encendido sin lo que necesita, salvo que se apaguen juntos', async () => {
    const a = armar();
    await a.encender(pago(['servicios', 'lavanderia']));
    expect(await a.apagar(['servicios'])).toBe('derecho.dependiente_activo');
    expect(await a.apagar(['servicios', 'lavanderia'])).toBe(2);
  });

  it('un dependiente ya vencido no estorba', async () => {
    const a = armar();
    await a.encender(pago(['servicios'], 'p1', null));
    await a.encender(pago(['lavanderia'], 'p2'));
    a.irA('2026-02-05');
    expect(await a.apagar(['servicios'])).toBe(1);
  });

  it('apaga un módulo que ya no está en ningún catálogo', async () => {
    const a = armar();
    await a.encender(pago(['servicios']));
    const sinCatalogo = new CambiarDerechos(a.repositorio, {
      vigenteEn: () => undefined,
      versiones: [],
    });
    const r = await sinCatalogo.apagar(enA, { modulos: ['servicios'], motivo: 'Retirado' });
    expect(r.ok && r.valor).toHaveLength(1);
  });

  it('rechaza sin módulos, el núcleo, sin motivo y lo que nunca se tuvo', async () => {
    const a = armar();
    expect(await a.apagar([])).toBe('derecho.sin_modulos');
    expect(await a.apagar(['nucleo'])).toBe('derecho.nucleo_implicito');
    expect(await a.apagar(['servicios'], '')).toBe('derecho.motivo_invalido');
    expect(await a.apagar(['servicios'])).toBe('derecho.sin_derecho');
  });
});
