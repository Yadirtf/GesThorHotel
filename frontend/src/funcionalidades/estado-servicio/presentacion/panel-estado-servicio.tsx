import type { Resultado } from '@gesthor/dominio';
import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { EstadoServicioConsultado } from '../aplicacion/consultar-estado-servicio';
import type { ErrorEstadoServicio } from '../dominio/error-estado-servicio';
import { ListaDependencias } from './lista-dependencias';
import { formatearFechaConsulta, presentacionNivel } from './textos-estado-servicio';
import { useEstadoServicio } from './use-estado-servicio';

const ID_TITULO = 'titulo-estado-servicio';

/** Panel que muestra si la API de GesThorHotel responde y en qué estado están sus dependencias. */
export function PanelEstadoServicio() {
  const { data: resultado, isFetching, refetch } = useEstadoServicio();

  return (
    <Tarjeta aria-labelledby={ID_TITULO} aria-busy={isFetching}>
      <h2 id={ID_TITULO} className="font-titulo text-subtitulo font-semibold text-texto">
        Estado del servicio
      </h2>
      <div role="status" aria-live="polite" className="mt-4 space-y-4">
        <ContenidoEstado resultado={resultado} />
      </div>
      <Boton
        variante="secundario"
        className="mt-6"
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        {isFetching ? 'Consultando…' : 'Volver a consultar'}
      </Boton>
    </Tarjeta>
  );
}

function ContenidoEstado({
  resultado,
}: {
  readonly resultado: Resultado<EstadoServicioConsultado, ErrorEstadoServicio> | undefined;
}) {
  if (!resultado) return <p className="text-texto-suave">Consultando el estado del servicio…</p>;
  if (!resultado.ok) return <p className="text-peligro-texto">{resultado.error.mensaje}</p>;
  return <DetalleEstado consultado={resultado.valor} />;
}

function DetalleEstado({ consultado }: { readonly consultado: EstadoServicioConsultado }) {
  const { estado, resumen } = consultado;
  const nivel = presentacionNivel[resumen.nivel];
  return (
    <>
      <p className="flex flex-wrap items-center gap-3">
        <InsigniaEstado tono={nivel.tono}>{nivel.texto}</InsigniaEstado>
        <span className="text-detalle text-texto-suave tabular-nums">
          Versión {estado.version} · consultado el{' '}
          <time dateTime={estado.fecha.toISOString()}>{formatearFechaConsulta(estado.fecha)}</time>
        </span>
      </p>
      <ListaDependencias dependencias={estado.dependencias} />
    </>
  );
}
