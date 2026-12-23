import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Temporada } from '../dominio/tarifas';
import { AvisoDeFallo } from './aviso-error-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { useAccionTarifas } from './use-tarifas';

export function EliminarTemporada({
  sedeId,
  temporada: { temporadaId, nombre },
  alTerminar,
}: {
  readonly sedeId: string;
  readonly temporada: Temporada;
  readonly alTerminar: (hecho: string) => void;
}) {
  const casos = useCasosTarifas();
  const [abierta, setAbierta] = useState<Confirmacion | null>(null);
  const eliminar = useAccionTarifas(sedeId, () => casos.eliminarTemporada(temporadaId));
  const cerrar = () => {
    setAbierta(null);
  };
  return (
    <Tarjeta aria-labelledby="titulo-eliminar-temporada" className="space-y-3">
      <h2 id="titulo-eliminar-temporada" className="font-titulo text-subtitulo font-semibold">
        Eliminar esta temporada
      </h2>
      <AvisoDeFallo resultado={eliminar.data} clave={eliminar.submittedAt} />
      <p className="text-texto-suave">
        Esas noches vuelven al precio normal y sin estancia mínima.
      </p>
      <Boton
        variante="secundario"
        className="h-auto max-w-full py-2 whitespace-normal text-peligro-texto"
        onClick={() => {
          setAbierta({
            titulo: `¿Eliminar la temporada ${nombre}?`,
            descripcion:
              'Esas noches vuelven al precio normal y sin estancia mínima. No se puede deshacer.',
            boton: 'Eliminar temporada',
            variante: 'peligro',
          });
        }}
      >
        Eliminar temporada
      </Boton>
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={eliminar.isPending}
        alCancelar={cerrar}
        alConfirmar={() => {
          eliminar.mutate(undefined, {
            onSuccess: (r) => {
              cerrar();
              if (r.ok) alTerminar(`Eliminaste la temporada ${nombre}`);
            },
          });
        }}
      />
    </Tarjeta>
  );
}
