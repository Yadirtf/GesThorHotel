import { leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';

const fechaDe = (texto: string) => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};
const hoy = fechaDe('2026-12-23');
const cambio = (campo: 'plazoDias' | 'cupo', antes: string | null, despues: string | null) => ({
  campo,
  de: null,
  antes,
  despues,
});

describe('las empresas en Actividad (#92)', () => {
  it('al registrarla dice su crédito; al cambiarlo, cómo era', () => {
    const cambios = [cambio('plazoDias', null, '30'), cambio('cupo', null, '5000000.00')];
    expect(
      detallesDe(movimientoDe({ tipo: 'companias.compania-creada', detalle: { cambios } }), hoy),
    ).toEqual(['Crédito: a 30 días', 'Tope del crédito: $\u00a05.000.000']);
    const sinTope = [cambio('plazoDias', null, '60'), cambio('cupo', null, null)];
    expect(
      detallesDe(
        movimientoDe({ tipo: 'companias.compania-actualizada', detalle: { cambios: sinTope } }),
        hoy,
      ),
    ).toEqual(['Crédito: antes paga al salir, ahora a 60 días', 'Tope del crédito: ninguno']);
    const quitado = [cambio('plazoDias', '1', null), cambio('cupo', '5000000.00', null)];
    expect(
      detallesDe(
        movimientoDe({
          tipo: 'companias.compania-actualizada',
          detalle: { campos: ['telefono', 'razonSocial'], cambios: quitado },
        }),
        hoy,
      ),
    ).toEqual([
      'Cambió el teléfono y la razón social',
      'Crédito: antes a 1 día, ahora paga al salir',
      'Tope del crédito: antes $\u00a05.000.000, ahora ninguno',
    ]);
  });
});
