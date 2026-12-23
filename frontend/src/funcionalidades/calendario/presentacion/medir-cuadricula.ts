/** Lo que hace falta saber de la pantalla para arrastrar. La cuadrícula marca cada fila con `data-dias`. */
const filasDe = (cuadricula: HTMLElement, habitacionId: string) =>
  cuadricula.querySelector<HTMLElement>(`[data-dias="${habitacionId}"]`);

/** La habitación bajo el puntero, aunque se salga por un lado; null sobre un título o fuera de la cuadrícula. */
export function habitacionEn(cuadricula: HTMLElement, y: number): string | null {
  const { left, width } = cuadricula.getBoundingClientRect();
  const debajo = document.elementFromPoint(left + width / 2, y);
  const fila = debajo?.closest('[role="row"]')?.querySelector<HTMLElement>('[data-dias]');
  return fila && cuadricula.contains(fila) ? (fila.dataset['dias'] ?? null) : null;
}

/** Dónde termina la fila de los días, si ya quedó fija arriba; 0 si todavía está en su sitio. */
export function techoDe(cuadricula: HTMLElement): number {
  const dias = cuadricula.querySelector('[role="row"]')?.getBoundingClientRect();
  const fija = dias && dias.top > cuadricula.getBoundingClientRect().top + 2;
  return fija ? dias.bottom : 0;
}

const barrasDe = (reservaId: string) =>
  document.querySelectorAll<HTMLElement>(`[data-reserva="${reservaId}"]`);

/** Devuelve el foco a esa reserva o, si ya no se ve, a la cuadrícula, sin mover la página. */
export function enfocarReserva(reservaId: string): void {
  const destino = barrasDe(reservaId)[0] ?? document.querySelector<HTMLElement>('[role="grid"]');
  destino?.focus({ preventScroll: true });
}

/** Atenúa la que se lleva en la mano. Aparte de React: volver a pintar 200 filas por esto se sentiría. */
export function atenuarReserva(reservaId: string): () => void {
  const barras = [...barrasDe(reservaId)];
  for (const barra of barras) barra.dataset['llevada'] = '';
  return () => {
    for (const barra of barras) delete barra.dataset['llevada'];
  };
}

/** Cuánto mide un día, en píxeles. */
export const anchoDelDia = (cuadricula: HTMLElement, habitacionId: string, dias: number): number =>
  (filasDe(cuadricula, habitacionId)?.getBoundingClientRect().width ?? 0) / dias;

/** Pone la sombra sobre esas noches de esa habitación. Con CSSOM: la CSP no deja estilos en línea. */
export function colocar(
  sombra: HTMLElement,
  cuadricula: HTMLElement,
  habitacionId: string,
  { inicio, fin }: { readonly inicio: number; readonly fin: number },
): void {
  const fila = filasDe(cuadricula, habitacionId)?.getBoundingClientRect();
  if (!fila) return;
  const base = cuadricula.getBoundingClientRect();
  const x = fila.left - base.left - cuadricula.clientLeft + inicio * fila.width;
  const y = fila.top - base.top - cuadricula.clientTop;
  sombra.style.setProperty('transform', `translate(${String(x)}px, ${String(y)}px)`);
  sombra.style.setProperty('width', `${String((fin - inicio) * fila.width)}px`);
  sombra.style.setProperty('height', `${String(fila.height)}px`);
}
