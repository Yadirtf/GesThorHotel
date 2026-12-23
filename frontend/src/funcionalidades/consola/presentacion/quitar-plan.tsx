import type { PlanOferta } from '@gesthor/catalogo';
import { exito } from '@gesthor/dominio';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';

import type { EstadoOferta } from '../dominio/oferta-editable';
import { AvisoError, errorDe } from './aviso-error';
import { useCasosConsola } from './contexto-consola';

interface PropiedadesQuitarPlan {
  readonly plan: PlanOferta;
  readonly estado: EstadoOferta;
  readonly alTerminar: (hecho: string) => void;
}

function useQuitar({ plan: { planId, nombre }, estado, alTerminar }: PropiedadesQuitarPlan) {
  const casos = useCasosConsola();
  const [abierta, setAbierta] = useState<Confirmacion | null>(null);
  const quitar = useMutation({
    mutationFn: async (deLoUltimo: boolean) => {
      const base = deLoUltimo ? await casos.consultar() : exito(estado);
      return base.ok ? casos.quitarPlan(base.valor, planId) : base;
    },
    onSuccess: () => {
      setAbierta(null);
    },
  });
  const enviar = (deLoUltimo: boolean) => {
    quitar.mutate(deLoUltimo, {
      onSuccess: (r) => {
        if (r.ok) alTerminar(`Quitaste ${nombre} del borrador`);
      },
    });
  };
  return { abierta, setAbierta, quitar, enviar };
}

export function QuitarPlan(propiedades: PropiedadesQuitarPlan) {
  const { nombre } = propiedades.plan;
  const { abierta, setAbierta, quitar, enviar } = useQuitar(propiedades);
  const error = errorDe(quitar.data);
  return (
    <div className="space-y-3">
      {error ? (
        <AvisoError error={error} clave={quitar.submittedAt}>
          {error.tipo === 'cambio' ? (
            <Boton
              variante="secundario"
              className="mt-3 max-w-full py-2 whitespace-normal"
              cargando={quitar.isPending}
              onClick={() => {
                enviar(true);
              }}
            >
              Quitarlo de todos modos
            </Boton>
          ) : null}
        </AvisoError>
      ) : null}
      <Boton
        variante="secundario"
        className="max-w-full py-2 whitespace-normal text-peligro-texto"
        onClick={() => {
          setAbierta({
            titulo: `¿Quitar ${nombre}?`,
            descripcion:
              'Sale del borrador con sus precios. Los hoteles lo siguen viendo, si ya estaba publicado, hasta que publiques otra vez.',
            boton: 'Quitar plan',
            variante: 'peligro',
          });
        }}
      >
        Quitar plan
      </Boton>
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={quitar.isPending}
        alCancelar={() => {
          setAbierta(null);
        }}
        alConfirmar={() => {
          enviar(false);
        }}
      />
    </div>
  );
}
