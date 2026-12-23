import type { KeyboardEvent, RefObject, SyntheticEvent } from 'react';

const RESULTADOS = 'a[data-resultado]';

const escribe = ({ key, ctrlKey, metaKey, altKey }: KeyboardEvent) =>
  key === 'Backspace' || (key.length === 1 && key !== ' ' && !ctrlKey && !metaKey && !altKey);

/** Buscar sin ratón: las flechas recorren los resultados y Enter busca ya o abre el único que hay. */
export function useTeclasResultados(
  referencia: RefObject<HTMLDialogElement | null>,
  vigente: boolean,
  alBuscarYa: () => void,
) {
  const resultados = () => [
    ...(referencia.current?.querySelectorAll<HTMLElement>(RESULTADOS) ?? []),
  ];
  return {
    alEnviar: (evento: SyntheticEvent) => {
      evento.preventDefault();
      if (!vigente) {
        alBuscarYa();
        return;
      }
      const [primero, ...otros] = resultados();
      if (otros.length === 0) primero?.click();
      else primero?.focus();
    },
    alTeclear: (evento: KeyboardEvent) => {
      const enlaces = resultados();
      const actual = enlaces.findIndex((enlace) => enlace === document.activeElement);
      const campo = referencia.current?.querySelector('input');
      // Seguir escribiendo desde un resultado vuelve al campo, con esa letra incluida.
      if (actual >= 0 && escribe(evento)) campo?.focus();
      if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
      if (evento.key === 'ArrowDown') enlaces[Math.min(actual + 1, enlaces.length - 1)]?.focus();
      else if (actual > 0) enlaces[actual - 1]?.focus();
      else campo?.focus();
      evento.preventDefault();
    },
  };
}
