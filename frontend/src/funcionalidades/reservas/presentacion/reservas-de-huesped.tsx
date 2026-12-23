import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useId, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { hoyEnElHotel } from '../dominio/estadia';
import type { HistorialDeHuesped } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { useServicioReservas } from './contexto-reservas';
import { textoCancelada, textoPorCobrar } from './textos-cancelar';

export interface PropiedadesReservasDeHuesped {
  readonly huespedId: string;
  readonly sedeId: string;
  /** Con una sola sede, nombrarla en cada reserva sobra. */
  readonly variasSedes: boolean;
  readonly enlaceReserva: (numero: number) => ReactNode;
}

/** «Sus reservas», en la ficha del huésped (#84): las de las sedes donde quien mira lleva reservas. */
export function ReservasDeHuesped(propiedades: PropiedadesReservasDeHuesped) {
  const { huespedId, sedeId } = propiedades;
  const servicio = useServicioReservas();
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['reservas', 'de-huesped', sedeId, huespedId],
    queryFn: () => servicio.deHuesped(huespedId),
    // Dice quién estuvo y cuándo: no queda guardado al salir de la pantalla.
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  const idTitulo = useId();
  return (
    <section aria-labelledby={idTitulo} className="space-y-3">
      <h2 id={idTitulo} className="font-titulo text-subtitulo font-semibold">
        Sus reservas
      </h2>
      {data?.ok ? (
        <Historial {...propiedades} historial={data.valor} />
      ) : data && !isFetching ? (
        <Aviso tono="peligro" titulo="No pudimos cargar sus reservas">
          <p>
            {data.error.tipo === 'sin-conexion'
              ? 'Revisa tu internet y vuelve a intentarlo.'
              : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
          </p>
          <Boton variante="secundario" className="mt-3" onClick={() => void refetch()}>
            Reintentar
          </Boton>
        </Aviso>
      ) : (
        <CargandoFichas etiqueta="Cargando sus reservas" cantidad={2} />
      )}
    </section>
  );
}

function Historial({
  historial: { reservas, hayMas },
  sedeId,
  variasSedes,
  enlaceReserva,
}: PropiedadesReservasDeHuesped & { readonly historial: HistorialDeHuesped }) {
  const [hoy] = useState(hoyEnElHotel);
  if (reservas.length === 0) {
    return (
      <p className="text-texto-suave">
        Aún no tiene reservas. Cuando reserve con sus datos, las verás aquí.
      </p>
    );
  }
  return (
    <>
      <ListaFichas etiqueta="Reservas del huésped">
        {reservas.map((r) => (
          <Ficha
            key={r.reservaId}
            titulo={`Reserva ${r.numero} · ${r.tipo}`}
            atenuada={r.cancelacion !== null}
            insignias={
              r.cancelacion ? (
                <InsigniaEstado tono="neutro">{textoCancelada(r.cancelacion)}</InsigniaEstado>
              ) : null
            }
            detalles={[textoEstadia(r, hoy), ...(variasSedes ? [`Sede: ${r.sede}`] : [])]}
            accion={
              <div className="flex w-full flex-wrap items-center justify-between gap-3">
                <span className="font-semibold tabular-nums">
                  {r.cancelacion ? textoPorCobrar(r.cancelacion) : textoDinero(r.total)}
                </span>
                {r.sedeId === sedeId ? (
                  enlaceReserva(r.numero)
                ) : (
                  <span className="text-detalle text-texto-suave">
                    Para abrirla, cambia a esa sede
                  </span>
                )}
              </div>
            }
          />
        ))}
      </ListaFichas>
      {hayMas ? <p className="text-texto-suave">Estas son las 20 más recientes.</p> : null}
    </>
  );
}
