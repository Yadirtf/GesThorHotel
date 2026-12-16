import { Esqueleto } from '@/compartido/ui/esqueleto';

/** Mientras carga: la forma de lo que vendrá (fichas o tarjetas), para que nada salte al llegar. */
export function CargandoFichas({
  etiqueta,
  cantidad = 3,
  alto = 'h-28',
}: {
  readonly etiqueta: string;
  readonly cantidad?: number;
  readonly alto?: string;
}) {
  return (
    <div aria-busy="true" aria-label={etiqueta} role="status" className="grid grid-cols-1 gap-3">
      {Array.from({ length: cantidad }, (_, i) => (
        <Esqueleto key={i} className={`${alto} rounded-tarjeta`} />
      ))}
    </div>
  );
}
