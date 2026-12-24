import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { pareceOlvidada } from '../dominio/caja';
import type { EnlaceCerrar } from './mi-caja';
import { AvisoCarga } from './aviso-carga';
import { nombreDe, textoCuando } from './textos-caja';
import { causaDe, useTurnos } from './use-caja';

/** Las de los demás, para quien supervisa: una que quedó olvidada la puede cerrar. */
export function CajasAbiertas({
  sedeId,
  enlaceCerrar,
}: {
  readonly sedeId: string;
  readonly enlaceCerrar: EnlaceCerrar;
}) {
  const consulta = useTurnos(sedeId, 'abiertas');
  const ajenas = consulta.data?.pages.flatMap((p) => p.turnos).filter((t) => !t.propia) ?? [];
  const causa = consulta.data ? null : causaDe(consulta.error);
  if (ajenas.length === 0 && !causa) return null;
  return (
    <section aria-labelledby="titulo-abiertas" className="space-y-4">
      <h2 id="titulo-abiertas" className="font-titulo text-subtitulo font-semibold">
        Cajas abiertas
      </h2>
      {causa ? (
        <AvisoCarga
          causa={causa}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : (
        <ListaFichas etiqueta="Cajas abiertas de otras personas">
          {ajenas.map((turno) => (
            <Ficha
              key={turno.id}
              titulo={nombreDe(turno)}
              insignias={
                pareceOlvidada(turno.abiertaEn, consulta.dataUpdatedAt) ? (
                  <InsigniaEstado tono="advertencia">Más de 16 horas</InsigniaEstado>
                ) : null
              }
              detalles={[
                `Desde ${textoCuando(turno.abiertaEn, consulta.dataUpdatedAt)}`,
                `Empezó con ${textoDinero(turno.base)}`,
              ]}
              accion={enlaceCerrar(turno.id, 'Contar y cerrar', false)}
            />
          ))}
        </ListaFichas>
      )}
    </section>
  );
}
