import { useEffect, useState } from 'react';

type Densidad = 'estandar' | 'guiada';

/**
 * Alterna entre la densidad estándar y la guiada (botones y texto más grandes),
 * aplicándola como atributo `data-densidad` en <html>.
 */
export function SelectorDensidad() {
  const [densidad, setDensidad] = useState<Densidad>('estandar');

  useEffect(() => {
    document.documentElement.dataset['densidad'] = densidad;
  }, [densidad]);

  const guiada = densidad === 'guiada';
  return (
    <button
      type="button"
      aria-pressed={guiada}
      onClick={() => {
        setDensidad(guiada ? 'estandar' : 'guiada');
      }}
      className="min-h-(--altura-control) rounded-lg border border-selva-700 px-(--relleno-control) text-(length:--texto-control) font-semibold text-selva-800 hover:bg-selva-50"
    >
      Modo guiado
    </button>
  );
}
