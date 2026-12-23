import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { FiltroFichas } from '@/compartido/ui/filtro-fichas';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  armarEmbudo,
  type Conversion,
  MINIMO_VISITAS,
  type Periodo,
  PERIODOS,
  sinVisitas,
} from '../dominio/embudo';
import { useCasosConversion } from './contexto-conversion';
import { Escalones } from './escalones';
import { conclusion, contar, ERRORES } from './textos-interes';

const OPCIONES = PERIODOS.map((dias) => ({ valor: String(dias), texto: `${String(dias)} días` }));

/** En qué paso se van los hoteles que arman su plan (#83). Solo la ve quien administra GesThorHotel. */
export function PaginaInteres() {
  const [dias, setDias] = useState<Periodo>(30);
  return (
    <>
      <EncabezadoPagina
        antetitulo="Consola de GesThorHotel"
        titulo="Interés en los planes"
        descripcion="Hasta dónde llega quien arma su plan."
      />
      <FiltroFichas
        etiqueta="Periodo"
        opciones={OPCIONES}
        elegida={String(dias)}
        alElegir={(valor) => {
          setDias(PERIODOS.find((p) => String(p) === valor) ?? 30);
        }}
      />
      <Numeros key={dias} dias={dias} />
    </>
  );
}

function Numeros({ dias }: { readonly dias: Periodo }) {
  const casos = useCasosConversion();
  const { data, dataUpdatedAt, isFetching, refetch } = useQuery({
    queryKey: ['consola', 'conversion', dias],
    queryFn: () => casos.consultar(dias),
    // Los números de una visita larga no cambian solos: un fallo al recargar no borra lo que se está leyendo.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (!data) return <CargandoFichas etiqueta="Cargando el interés" cantidad={1} alto="h-150" />;
  if (data.ok) return <Resultados conversion={data.valor} dias={dias} />;
  const { titulo, detalle } = ERRORES[data.error];
  return (
    <ZonaEnfocada key={dataUpdatedAt}>
      <Aviso tono="peligro" titulo={titulo}>
        <p>{detalle}</p>
        {data.error === 'sin-permiso' ? null : (
          <Boton
            variante="secundario"
            className="mt-3"
            cargando={isFetching}
            onClick={() => void refetch()}
          >
            Reintentar
          </Boton>
        )}
      </Aviso>
    </ZonaEnfocada>
  );
}

function Resultados({
  conversion,
  dias,
}: {
  readonly conversion: Conversion;
  readonly dias: Periodo;
}) {
  const embudo = armarEmbudo(conversion);
  if (sinVisitas(conversion)) {
    return (
      <EstadoVacio
        icono="ojo"
        titulo={`Nadie ha visto los precios en estos ${String(dias)} días`}
        descripcion="Cuando alguien abra Arma tu plan, aquí verás hasta dónde llega."
      />
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
      <Tarjeta aria-labelledby="interes-pasos" className="space-y-6">
        <h2 id="interes-pasos" className="font-titulo text-subtitulo font-semibold text-balance">
          {embudo.pocas ? 'Hasta dónde llegaron' : conclusion(embudo.peor)}
        </h2>
        {embudo.pocas ? (
          <Aviso tono="info" titulo="Todavía son pocas visitas">
            Con menos de {MINIMO_VISITAS} no se puede saber dónde se van.
          </Aviso>
        ) : null}
        <Escalones embudo={embudo} />
        <p className="text-detalle text-texto-suave">
          Se cuenta una vez por pestaña: una persona puede aparecer más de una vez. No se cuenta a
          quien ya entró a su hotel.
        </p>
      </Tarjeta>
      <Tarjeta aria-labelledby="interes-whatsapp" className="space-y-1">
        <h2 id="interes-whatsapp" className="font-medium">
          Prefirieron WhatsApp
        </h2>
        <p className="font-titulo text-titulo font-semibold tabular-nums">
          {contar(conversion['armador-whatsapp'])}
        </p>
        <p className="text-detalle text-texto-suave">
          Pueden estar también entre los que no siguieron.
        </p>
      </Tarjeta>
    </div>
  );
}
