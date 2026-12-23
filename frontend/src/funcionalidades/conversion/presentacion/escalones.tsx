import { BarraProporcion } from '@/compartido/ui/barra-proporcion';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import type { Embudo, Escalon } from '../dominio/embudo';
import { contar, NOMBRES } from './textos-interes';

/** Los pasos en orden, cada uno con cuántos llegaron y cuántos se quedaron antes. */
export function Escalones({ embudo }: { readonly embudo: Embudo }) {
  const total = embudo.escalones[0]?.veces ?? 0;
  return (
    <ol className="space-y-6">
      {embudo.escalones.map((escalon) => (
        <li key={escalon.paso} className="space-y-2">
          <div className="flex items-end justify-between gap-4">
            <span className="min-w-0 font-medium">{NOMBRES[escalon.paso]}</span>
            <strong className="shrink-0 font-titulo text-subtitulo font-semibold tabular-nums">
              {contar(escalon.veces)}
            </strong>
          </div>
          <BarraProporcion parte={escalon.veces} entero={total} className="h-2.5 w-full" />
          <Detalle escalon={escalon} conPorcentaje={!embudo.pocas} />
          {embudo.peor === escalon.paso ? (
            <InsigniaEstado tono="advertencia">Aquí se va la mayor cantidad</InsigniaEstado>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function Detalle({
  escalon: { veces, perdidos, porcentaje },
  conPorcentaje,
}: {
  readonly escalon: Escalon;
  readonly conPorcentaje: boolean;
}) {
  if (perdidos === null || perdidos === 0) return null;
  const antes = contar(perdidos + veces);
  const quedaron = `${contar(perdidos)} de ${antes} no ${perdidos === 1 ? 'llegó' : 'llegaron'} aquí`;
  return (
    <p className="text-detalle text-texto-suave">
      {perdidos < 0
        ? 'Más que en el paso anterior'
        : `${quedaron}${conPorcentaje && porcentaje !== null ? ` (${String(porcentaje)} %)` : ''}`}
    </p>
  );
}
