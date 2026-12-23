import {
  CATALOGO_VIGENTE as CATALOGO,
  type Cotizacion,
  type CotizacionSede,
} from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { cn } from '@/compartido/ui/cn';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { explicarLinea, nombreDeLinea, textoHabitaciones } from './textos-armador';

/** Con más sedes que estas, cada una se abre solo si se quiere ver. */
export const SEDES_ABIERTAS = 3;

/** El desglose tal como lo da el catálogo: aquí no se calcula nada. */
export function Desglose({ cotizacion }: { readonly cotizacion: Cotizacion }) {
  const { sedes, subtotal, iva, tasaIva, total, ivaConfirmado } = cotizacion;
  return (
    <div className="space-y-4">
      {sedes.map((sede) =>
        sedes.length > SEDES_ABIERTAS ? (
          <details key={sede.numero}>
            <summary className="min-h-11 cursor-pointer content-center font-semibold">
              Sede {sede.numero}: {textoDinero(sede.subtotal)}
            </summary>
            <Lineas sede={sede} />
          </details>
        ) : (
          <div key={sede.numero} className="space-y-2">
            {sedes.length > 1 ? (
              <h3 className="font-semibold">
                Sede {sede.numero}, {textoHabitaciones(sede.habitaciones)}
              </h3>
            ) : null}
            <Lineas sede={sede} />
          </div>
        ),
      )}
      <dl className="space-y-1 border-t border-borde pt-3">
        <Linea nombre="Subtotal" valor={textoDinero(subtotal)} />
        <Linea
          nombre={`IVA ${tasaIva.aTexto()} %${ivaConfirmado ? '' : ' (por confirmar)'}`}
          valor={textoDinero(iva)}
        />
        <Linea
          nombre="Total al mes"
          valor={textoDinero(total)}
          className="pt-2 text-subtitulo font-semibold"
        />
      </dl>
    </div>
  );
}

function Lineas({ sede }: { readonly sede: CotizacionSede }) {
  return (
    <dl className="space-y-2">
      {sede.lineas.map((linea) => {
        const modulo = CATALOGO.buscar(linea.modulo);
        return (
          <Linea
            key={linea.modulo}
            nombre={nombreDeLinea(linea)}
            valor={textoDinero(linea.precio)}
            detalle={modulo ? explicarLinea(linea, sede, modulo) : null}
          />
        );
      })}
    </dl>
  );
}

function Linea({
  nombre,
  valor,
  detalle = null,
  className,
}: {
  readonly nombre: string;
  readonly valor: string;
  readonly detalle?: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4', className)}>
      <dt className="min-w-0">
        {nombre}
        {detalle ? (
          <span className="block text-detalle font-normal text-texto-suave">{detalle}</span>
        ) : null}
      </dt>
      <dd className="shrink-0 tabular-nums">{valor}</dd>
    </div>
  );
}
