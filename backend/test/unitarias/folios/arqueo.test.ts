import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  arquear,
  type DiferenciaExplicada,
  esperadoDe,
  leerConteo,
  mismoCierre,
} from '../../../src/modulos/folios/dominio/arqueo';
import type { Medio } from '../../../src/modulos/folios/dominio/movimiento';
import { leerBase } from '../../../src/modulos/folios/dominio/turno-caja';
import { montos } from './caja-en-memoria';
import { pesos } from './folios-en-memoria';

const e = (
  medio: Medio,
  valor: bigint,
  motivo: DiferenciaExplicada['motivo'] = 'sin-explicacion',
): DiferenciaExplicada => ({ medio, valor: pesos(valor), motivo });
const resultado = (
  esperado: Parameters<typeof montos>[0],
  contado: Parameters<typeof montos>[0],
  explicadas: DiferenciaExplicada[] = [],
) => {
  const r = arquear(montos(esperado), montos(contado), explicadas);
  if (!r.ok) return r.error.codigo;
  return r.valor.cierra
    ? r.valor.renglones.map((x) => x.motivo)
    : r.valor.diferencias.map((d) => `${d.medio} ${d.valor.aTexto()}`);
};
const CUADRA = [null, null, null, null];

describe('lo que debía haber (#97)', () => {
  it('la base solo suma al efectivo, y puede haberse devuelto más de lo recibido', () => {
    const r = esperadoDe(pesos(50_000n), montos({ efectivo: -20_000n, nequi: -5_000n }));
    expect([r.efectivo.aTexto(), r.nequi.aTexto(), r.tarjeta.aTexto()]).toEqual([
      ...['30000.00', '-5000.00', '0.00'],
    ]);
  });

  it('la base va de $ 0 a $ 100.000.000', () => {
    const base = (n: bigint) => leerBase(pesos(n)).ok;
    expect([0n, 100_000_000n, -1n, 100_000_001n].map(base)).toEqual([true, true, false, false]);
  });

  it('ni la base ni lo contado traen centavos', () => {
    const conCentavos = Dinero.deCentavos(500_050n);
    expect(leerBase(conCentavos).ok).toBe(false);
    expect(leerConteo({ ...montos(), nequi: conCentavos }).ok).toBe(false);
  });

  it('del cajón no sale lo que no hay; de los demás medios, sí', () => {
    expect(leerConteo(montos({ efectivo: -1n })).ok).toBe(false);
    expect(leerConteo(montos({ nequi: -1n })).ok).toBe(true);
    expect(leerConteo(montos({ tarjeta: 1_000_000_000_000n })).ok).toBe(false);
    expect(leerConteo(montos({ tarjeta: -1_000_000_000_000n })).ok).toBe(false);
  });
});

describe('comparar el conteo', () => {
  it('cierra si cuadra, aunque sea todo cero o en contra', () => {
    expect(resultado({}, {})).toEqual(CUADRA);
    expect(resultado({ nequi: -5n, efectivo: 3n }, { nequi: -5n, efectivo: 3n })).toEqual(CUADRA);
  });

  it('dice lo que sobra y lo que falta, sin sumar medios', () => {
    expect(resultado({ efectivo: 10n }, { nequi: 10n })).toEqual([
      'efectivo -10.00',
      'nequi 10.00',
    ]);
  });

  it('cierra solo si cada diferencia, tal como está, trae su motivo', () => {
    const [esperado, contado] = [{ efectivo: 10n }, { nequi: 10n }];
    const FALTA = ['efectivo -10.00', 'nequi 10.00'];
    expect(resultado(esperado, contado, [e('efectivo', -10n)])).toEqual(FALTA);
    expect(resultado(esperado, contado, [e('efectivo', -9n), e('nequi', 10n)])).toEqual(FALTA);
    expect(resultado(esperado, contado, [e('efectivo', -10n), e('tarjeta', 10n)])).toEqual(FALTA);
    const todas = [e('nequi', 10n, 'medio-equivocado'), e('efectivo', -10n, 'cambio-mal-dado')];
    expect(resultado(esperado, contado, todas)).toEqual([
      ...['cambio-mal-dado', null, 'medio-equivocado', null],
    ]);
  });

  it('si lo que explicó ya no está y todo cuadra, cierra sin motivo', () => {
    expect(resultado({}, {}, [e('efectivo', -10n)])).toEqual(CUADRA);
  });

  it.each([
    ['por-confirmar', 'efectivo'],
    ['cambio-mal-dado', 'nequi'],
    ['gasto-o-retiro', 'tarjeta'],
  ] as const)('«%s» no sirve para %s', (motivo, medio) => {
    expect(resultado({ [medio]: 1n }, {}, [e(medio, -1n, motivo)])).toBe('caja.motivo_invalido');
  });

  it.each([
    ['gasto-o-retiro', 'efectivo'],
    ['por-confirmar', 'nequi'],
  ] as const)('«%s» no explica que sobre en %s', (motivo, medio) => {
    expect(resultado({}, { [medio]: 1n }, [e(medio, 1n, motivo)])).toBe('caja.motivo_invalido');
  });

  it('reconoce el mismo cierre por el conteo y los motivos', () => {
    const r = arquear(montos({ nequi: 5n }), montos(), [e('nequi', -5n, 'por-confirmar')]);
    const renglones = r.ok && r.valor.cierra ? r.valor.renglones : [];
    const mismo = (contado: bigint, motivo: DiferenciaExplicada['motivo']) =>
      mismoCierre(renglones, montos({ nequi: contado }), [e('nequi', -5n, motivo)]);
    expect([
      mismo(0n, 'por-confirmar'),
      mismo(1n, 'por-confirmar'),
      mismo(0n, 'otro-turno'),
    ]).toEqual([true, false, false]);
  });
});
