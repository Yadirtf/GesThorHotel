import { useId } from 'react';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { CargaFallida } from './carga-fallida';
import { FrasesHuesped } from './frases-huesped';
import { usePoliticas } from './use-politicas';

/** Lo que hay que decirle al huésped antes de reservar, para otra pantalla. */
export function FrasesDeLaSede({ sedeId }: { readonly sedeId: string }) {
  const id = useId();
  const consulta = usePoliticas(sedeId);
  const { data } = consulta;
  return (
    <Tarjeta aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-titulo text-subtitulo font-semibold">
        Qué decirle
      </h2>
      {!data ? (
        <div role="status" aria-busy="true" aria-label="Cargando las políticas">
          <EsqueletoTexto lineas={4} />
        </div>
      ) : data.ok ? (
        <FrasesHuesped politicas={data.valor} />
      ) : (
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      )}
    </Tarjeta>
  );
}
