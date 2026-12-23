import { describe, expect, it } from 'vitest';
import {
  type CambiosPedidos,
  validarCambiosTemporada,
  validarTemporadaNueva,
} from '../../../src/modulos/tarifas/dominio/politica-temporadas';
import type { Temporada } from '../../../src/modulos/tarifas/dominio/tarifario';
import { temporada, uuid } from './tarifas-en-memoria';

const PEDIDA = {
  temporadaId: uuid(50),
  nombre: 'Semana Santa',
  desde: '2027-03-20',
  hasta: '2027-03-28',
  precios: [],
};
const crear = (estanciaMinima: number | null | undefined, actuales: readonly Temporada[] = []) => {
  const r = validarTemporadaNueva({ ...PEDIDA, estanciaMinima }, actuales, []);
  return r.ok ? r.valor : r.error.codigo;
};

/** Estancia mínima de una temporada (#79). */
describe('estancia mínima de una temporada', () => {
  it('de 2 a 30 noches enteras; con mínimo no hacen falta precios', () => {
    for (const buena of [2, 3, 30]) {
      expect(crear(buena)).toMatchObject({ temporada: { estanciaMinima: buena, precios: [] } });
    }
    for (const mala of [1, 0, -2, 31, 2.5, Number.NaN, Infinity]) {
      expect(crear(mala), String(mala)).toBe('temporada.estancia_invalida');
    }
    for (const sin of [null, undefined]) expect(crear(sin)).toBe('temporada.vacia');
  });

  it('el reintento tiene que pedir el mismo mínimo', () => {
    const hecha = crear(3);
    if (typeof hecha === 'string') throw new Error(hecha);
    expect(crear(3, [hecha.temporada])).toMatchObject({ repetida: true });
    for (const otro of [4, null]) {
      const precios = [{ tipoId: uuid(1), precio: '180000' }];
      const r = validarTemporadaNueva(
        { ...PEDIDA, precios, estanciaMinima: otro },
        [hecha.temporada],
        [],
      );
      expect(r).toMatchObject({ error: { codigo: 'temporada.id_en_uso' } });
    }
  });

  const cambiar = (previa: Temporada, pedidos: CambiosPedidos) =>
    validarCambiosTemporada(previa, pedidos, [previa], []);
  const conPrecio = { ...temporada(10, '2027-03-20', '2027-03-28'), estanciaMinima: 3 };
  const sinPrecio = { ...conPrecio, precios: [] };

  it('se pone, se cambia y se quita; no decirla la conserva', () => {
    for (const [pedido, queda, campos] of [
      [{ estanciaMinima: 5 }, 5, ['estanciaMinima']],
      [{ estanciaMinima: null }, null, ['estanciaMinima']],
      [{ estanciaMinima: 3 }, 3, []],
      [{ nombre: 'Otra' }, 3, ['nombre']],
    ] as const) {
      const r = cambiar(conPrecio, pedido);
      expect(r).toMatchObject({ valor: { temporada: { estanciaMinima: queda }, campos } });
    }
    expect(cambiar(conPrecio, { estanciaMinima: 31 })).toMatchObject({
      error: { codigo: 'temporada.estancia_invalida' },
    });
  });

  it('no se queda sin precios y sin mínimo', () => {
    const vacia = { error: { codigo: 'temporada.vacia' } };
    const sinSuPrecio = [{ tipoId: uuid(1), precio: null }];
    expect(cambiar(sinPrecio, { estanciaMinima: null })).toMatchObject(vacia);
    expect(cambiar(conPrecio, { estanciaMinima: null, precios: sinSuPrecio })).toMatchObject(vacia);
    expect(cambiar(conPrecio, { precios: sinSuPrecio }).ok).toBe(true);
  });
});
