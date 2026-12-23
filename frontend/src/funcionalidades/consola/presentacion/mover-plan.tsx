import type { PlanOferta } from '@gesthor/catalogo';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';

import type { EstadoOferta } from '../dominio/oferta-editable';
import { errorDe } from './aviso-error';
import { useCasosConsola } from './contexto-consola';

/** El orden en que los hoteles ven los planes. */
export function useOrden(estado: EstadoOferta, recargar: () => Promise<unknown>) {
  const casos = useCasosConsola();
  const [dicho, setDicho] = useState<string | null>(null);
  const mover = useMutation({
    mutationFn: async ({ plan, pasos }: { plan: PlanOferta; pasos: -1 | 1; lugar: number }) => {
      const r = await casos.moverPlan(estado, plan.planId, pasos);
      // También si falló: otra pestaña pudo cambiarlos.
      await recargar();
      return r;
    },
    onSuccess: (r, { plan, pasos, lugar }) => {
      setDicho(r.ok ? `${plan.nombre} quedó en el lugar ${lugar + pasos + 1}` : null);
    },
  });
  return {
    dicho,
    error: errorDe(mover.data),
    intento: mover.submittedAt,
    ocupado: mover.isPending,
    mover: mover.mutate,
  };
}

export function MoverPlan({
  plan,
  lugar,
  esUltimo,
  orden,
}: {
  readonly plan: PlanOferta;
  readonly lugar: number;
  readonly esUltimo: boolean;
  readonly orden: ReturnType<typeof useOrden>;
}) {
  return (
    <>
      {([-1, 1] as const).map((pasos) => {
        const verbo = pasos < 0 ? 'Subir' : 'Bajar';
        const enElBorde = pasos < 0 ? lugar === 0 : esUltimo;
        return (
          <Boton
            key={verbo}
            variante="fantasma"
            aria-label={`${verbo} ${plan.nombre}`}
            // Con disabled se perdería el foco al llegar al borde.
            aria-disabled={enElBorde || orden.ocupado}
            className={enElBorde ? 'aria-disabled:cursor-default aria-disabled:opacity-40' : ''}
            onClick={() => {
              if (!enElBorde && !orden.ocupado) orden.mover({ plan, pasos, lugar });
            }}
          >
            {verbo}
          </Boton>
        );
      })}
    </>
  );
}
