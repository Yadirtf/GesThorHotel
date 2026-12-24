import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Plan } from '../dominio/planes';
import { AvisoDeFallo } from './aviso-error-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { useAccionTarifas } from './use-tarifas';

export function ArchivarPlan({
  sedeId,
  plan: { planId, nombre, convenio },
  alTerminar,
}: {
  readonly sedeId: string;
  readonly plan: Plan;
  readonly alTerminar: (hecho: string) => void;
}) {
  const casos = useCasosTarifas();
  const [abierta, setAbierta] = useState<Confirmacion | null>(null);
  const archivar = useAccionTarifas(sedeId, () => casos.archivarPlan(planId));
  const consecuencia = `Ya no se podrá elegir al reservar. Las reservas que lo tienen no cambian.${
    convenio ? ' Las empresas que lo tienen quedan sin tarifa de convenio.' : ''
  }`;
  const cerrar = () => {
    setAbierta(null);
  };
  return (
    <Tarjeta aria-labelledby="titulo-archivar-plan" className="space-y-3">
      <h2 id="titulo-archivar-plan" className="font-titulo text-subtitulo font-semibold">
        Archivar este plan
      </h2>
      <AvisoDeFallo resultado={archivar.data} clave={archivar.submittedAt} />
      <p className="text-texto-suave">{consecuencia}</p>
      <Boton
        variante="secundario"
        className="h-auto max-w-full py-2 whitespace-normal text-peligro-texto"
        onClick={() => {
          setAbierta({
            titulo: `¿Archivar el plan ${nombre}?`,
            descripcion: `${consecuencia} No se puede deshacer.`,
            boton: 'Archivar plan',
            variante: 'peligro',
          });
        }}
      >
        Archivar plan
      </Boton>
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={archivar.isPending}
        alCancelar={cerrar}
        alConfirmar={() => {
          archivar.mutate(undefined, {
            onSuccess: (r) => {
              cerrar();
              if (r.ok) alTerminar(`Archivaste el plan ${nombre}`);
            },
          });
        }}
      />
    </Tarjeta>
  );
}
