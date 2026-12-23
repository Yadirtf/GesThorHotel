import type { Cotizacion } from '@gesthor/catalogo';
import { useEffect, useState } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { textoFaltan } from './textos-armador';
import type { PlanVivo } from './use-plan';

export const ID_RESUMEN = 'tu-plan';
const PAUSA_MS = 600;

/** En el celular el resumen queda abajo: el total acompaña las preguntas hasta llegar a él. */
export function BarraTotal({
  vivo: { plan, cotizacion, faltan, nombres },
}: {
  readonly vivo: PlanVivo;
}) {
  return (
    <BarraAcciones
      fija
      className="lg:hidden"
      estado={
        cotizacion ? (
          <>
            <span className="block text-cuerpo font-semibold text-texto tabular-nums">
              {textoDinero(cotizacion.total)} al mes
            </span>
            {cotizacion.ivaConfirmado ? 'Con IVA' : 'Con IVA por confirmar'}
          </>
        ) : (
          textoFaltan(faltan, plan.length, nombres)
        )
      }
    >
      <a
        href={`#${ID_RESUMEN}`}
        className="inline-flex min-h-11 items-center font-semibold text-primario underline underline-offset-4"
      >
        Ver detalle
      </a>
    </BarraAcciones>
  );
}

/** El lector de pantalla oye el total cuando se deja de escribir, no con cada cifra. */
export function TotalAnunciado({ cotizacion }: { readonly cotizacion: Cotizacion | null }) {
  const texto = cotizacion ? `Total: ${textoDinero(cotizacion.total)} al mes.` : '';
  const [dicho, setDicho] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => {
      setDicho(texto);
    }, PAUSA_MS);
    return () => {
      clearTimeout(espera);
    };
  }, [texto]);
  return (
    <p role="status" className="sr-only">
      {dicho}
    </p>
  );
}
