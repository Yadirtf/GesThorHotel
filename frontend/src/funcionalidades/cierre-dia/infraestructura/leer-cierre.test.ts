import { describe, expect, it } from 'vitest';

import { alternar, conciliar, porRevisar } from '../dominio/marcas';
import { aCierre, DatoIlegible, esquemaCierre } from './leer-cierre';

const llegada = (reservaId: string, cambio: object = {}) => ({
  ...{ reservaId, numero: 1006, huesped: null, habitacion: '205', conSenales: false },
  ...{ entrada: '2026-12-29', salida: '2026-12-31' },
  noLlego: { penalidad: '48000.00', hastaCuando: '2027-01-05' },
  ...cambio,
});
const crudo = (cambio: object = {}) =>
  esquemaCierre.parse({
    ultimoCerrado: null,
    porCerrar: { desde: '2026-12-29', hasta: '2026-12-29' },
    llegadas: [llegada('a'), llegada('b', { conSenales: true })],
    ...{ hayMasLlegadas: false, salidas: [], hayMasSalidas: false },
    cajas: [{ persona: null, abiertaEn: '2026-12-29T19:10:00.000Z' }],
    hayMasCajas: false,
    ...cambio,
  });

describe('leer el cierre (#109)', () => {
  it('convierte el dinero, las fechas y las horas', () => {
    const cierre = aCierre(crudo());
    expect(cierre.llegadas[0]?.noLlego?.penalidad.aTexto()).toBe('48000.00');
    expect(cierre.cajas[0]?.abiertaEn.getTime()).toBe(Date.parse('2026-12-29T19:10:00.000Z'));
  });

  it.each([
    [
      'otro cobro',
      { llegadas: [llegada('a', { noLlego: { penalidad: 'x', hastaCuando: '2027-01-05' } })] },
    ],
    ['un día que no existe', { ultimoCerrado: '2026-02-30' }],
    ['días al revés', { porCerrar: { desde: '2026-12-29', hasta: '2026-12-28' } }],
    ['una hora ilegible', { cajas: [{ persona: null, abiertaEn: 'ayer' }] }],
  ])('con %s prefiere fallar a mostrarlo', (_, cambio) => {
    expect(() => aCierre(crudo(cambio))).toThrow(DatoIlegible);
  });
});

describe('las marcas de «No llegó»', () => {
  const { llegadas } = aCierre(crudo());
  const [a, b] = llegadas;
  if (!a || !b) throw new Error('faltan llegadas');

  it('se ponen y se quitan sin repetirse, y nunca con el plazo vencido', () => {
    const una = alternar([], a, true);
    expect(alternar(una, a, true)).toHaveLength(1);
    expect(alternar(una, a, false)).toEqual([]);
    expect(alternar([], { ...a, noLlego: null }, true)).toEqual([]);
  });

  it('las que quizá sí llegaron van primero al confirmar', () => {
    const marcas = alternar(alternar([], a, true), b, true);
    expect(porRevisar(marcas).map((m) => m.reservaId)).toEqual(['b', 'a']);
  });

  it('valen mientras nada cambie; que desaparezcan las señales no estorba', () => {
    const marcas = alternar(alternar([], a, true), b, true);
    const sinSenales = { llegadas: [{ ...b, conSenales: false }] };
    expect(conciliar(marcas, { llegadas }).quitadas).toEqual([]);
    expect(conciliar(marcas, sinSenales)).toMatchObject({
      siguen: [{ reservaId: 'b' }],
      quitadas: [{ porque: 'resuelta' }],
    });
  });
});
