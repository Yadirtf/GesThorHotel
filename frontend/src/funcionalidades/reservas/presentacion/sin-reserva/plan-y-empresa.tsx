import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { conEmpresa } from '../../dominio/borrador';
import { SeccionEmpresa } from '../seccion-empresa';
import { SeccionPlan } from '../seccion-plan';
import type { Recibir } from './use-recibir';

/** Casi siempre es la tarifa normal y sin empresa: no ocupa la pantalla hasta que se pida. */
export function PlanYEmpresa({
  recibir,
  empresa,
}: {
  readonly recibir: Recibir;
  /** null con PIN, o sin el permiso de verlas. */
  readonly empresa: { readonly enlaceNueva: ReactNode } | null;
}) {
  const { recibido, cotizada, normal, errores, cambiar } = recibir;
  const { plan, compania } = recibido;
  const [tocado, setTocado] = useState(false);
  const abierto = tocado || plan !== null || compania !== null;
  const hayPlanes = (recibir.ultimaCotizada?.planes.length ?? 0) > 0 || plan !== null;
  if (!empresa && !hayPlanes) return null;
  if (!abierto) {
    const que = [...(hayPlanes ? ['Tarifa normal'] : []), ...(empresa ? ['sin empresa'] : [])];
    const texto = que.join(', ');
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-texto-suave">{texto.charAt(0).toUpperCase() + texto.slice(1)}</p>
        <Boton
          variante="fantasma"
          aria-label={`Cambiar ${[...(hayPlanes ? ['la tarifa'] : []), ...(empresa ? ['la empresa'] : [])].join(' o ')}`}
          onClick={() => {
            setTocado(true);
          }}
        >
          Cambiar
        </Boton>
      </div>
    );
  }
  const opciones = (
    <div className="space-y-6">
      {empresa ? (
        <SeccionEmpresa
          compania={compania}
          eligiendo={recibir.eligiendoEmpresa}
          error={errores.compania}
          enlaceNueva={empresa.enlaceNueva}
          alEligiendo={recibir.setEligiendoEmpresa}
          alElegir={(elegida) => {
            cambiar(conEmpresa(recibido, elegida));
          }}
        />
      ) : null}
      <SeccionPlan
        cotizacion={cotizada}
        habitacion={normal}
        plan={plan}
        error={errores.plan}
        alCambiar={({ plan: elegido }) => {
          cambiar({ plan: elegido, planElegido: true });
        }}
      />
    </div>
  );
  // El botón que lo abrió ya no está: el foco sigue en lo que apareció.
  return tocado ? <ZonaEnfocada>{opciones}</ZonaEnfocada> : opciones;
}
