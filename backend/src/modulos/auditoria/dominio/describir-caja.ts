import { type Carga, lista, texto } from './leer-carga';
import type { Cambio } from './movimiento';

/** Lo que faltó (en contra) o sobró en cada medio y, si se cerró, por qué. */
const diferenciasDeCaja = (c: Carga): readonly Cambio[] =>
  lista(c.diferencias).flatMap(({ medio, valor, motivo }) => {
    const de = texto(medio);
    const hallada = texto(valor);
    if (!de || !hallada) return [];
    const porque = texto(motivo);
    return [
      { campo: 'diferenciaCaja' as const, de, antes: null, despues: hallada },
      ...(porque ? [{ campo: 'motivoCaja' as const, de, antes: null, despues: porque }] : []),
    ];
  });

const contada = (c: Carga, nombreDe: (id: unknown) => string | null) => ({
  referencia: nombreDe(c.miembroId),
  cambios: diferenciasDeCaja(c),
});

/** Lo que pasa con la caja de cada turno (#97). La referencia es de quién era la caja. */
export const DE_LA_CAJA = {
  'folios.caja-abierta': (c: Carga) => ({
    cambios: [{ campo: 'baseCaja' as const, de: null, antes: null, despues: texto(c.base) }],
  }),
  'folios.caja-descuadrada': contada,
  'folios.caja-cerrada': contada,
};
