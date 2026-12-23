import { exito } from '@gesthor/dominio';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Paso } from '../dominio/embudo';
import { crearPasosContados } from './pasos-contados-local';
import { crearCasosConversion } from '../aplicacion/casos-conversion';

const armar = () => {
  const sumar = vi.fn<(paso: Paso) => void>();
  const consultar = () =>
    Promise.resolve(
      exito({
        'armador-abierto': 0,
        'armador-precio': 0,
        'armador-cuenta': 0,
        'armador-whatsapp': 0,
        'cuenta-creada': 0,
      }),
    );
  return { sumar, casos: crearCasosConversion({ sumar, consultar }, crearPasosContados()) };
};
afterEach(() => {
  vi.restoreAllMocks();
  globalThis.sessionStorage.clear();
});

describe('contar los pasos del armador (#83)', () => {
  it('una vez por pestaña, aunque se recargue la página', () => {
    const { casos, sumar } = armar();
    casos.contar('armador-abierto');
    casos.contar('armador-abierto');
    casos.contar('armador-precio');
    const recargada = armar();
    recargada.casos.contar('armador-abierto');
    recargada.casos.contar('cuenta-creada');
    expect(sumar.mock.calls).toEqual([['armador-abierto'], ['armador-precio']]);
    expect(recargada.sumar.mock.calls).toEqual([['cuenta-creada']]);
  });

  it('quien no vio los precios aquí no cuenta como paso siguiente', () => {
    const { casos, sumar } = armar();
    casos.contar('cuenta-creada');
    casos.contar('armador-cuenta');
    expect(sumar).not.toHaveBeenCalled();
  });

  it('si el navegador no deja guardar, cuenta igual con la memoria', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const { casos, sumar } = armar();
    casos.contar('armador-abierto');
    casos.contar('armador-abierto');
    casos.contar('armador-whatsapp');
    expect(sumar.mock.calls).toEqual([['armador-abierto'], ['armador-whatsapp']]);
  });
});
