import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { OpcionesDetalladas } from '@/compartido/ui/opciones-detalladas';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Borrador } from '../dominio/borrador';
import { noOfrecibles, ofrecibles, type TipoOfrecible } from '../dominio/cotizacion';
import type { Cotizacion } from '../dominio/reserva';
import { NoDisponibles, NoHay } from './no-hay-habitacion';
import { detalleFallo, porQueNoSeOfrece, textoLibres, textoPorNoche } from './textos-precio';
import type { useCotizacion } from './use-reservas';

export interface PropiedadesSeccionTipo {
  readonly borrador: Borrador;
  readonly elegido: TipoOfrecible | null;
  readonly cotizacion: ReturnType<typeof useCotizacion>;
  /** Las fechas están completas: hay algo que preguntar. */
  readonly conFechas: boolean;
  readonly error: string | undefined;
  readonly enlaceHabitaciones: ReactNode;
  readonly enlaceTarifas: ReactNode;
  readonly alCambiar: (cambio: Partial<Borrador>) => void;
}

export function SeccionTipo(datos: PropiedadesSeccionTipo) {
  return (
    <SeccionFormulario titulo="¿Qué habitación?">
      <Contenido {...datos} />
    </SeccionFormulario>
  );
}

function Contenido({ cotizacion, conFechas, ...datos }: PropiedadesSeccionTipo) {
  const { respuesta, cargando, reintentar } = cotizacion;
  if (!conFechas) {
    return <p className="text-texto-suave">Elige las fechas para ver qué hay libre.</p>;
  }
  if (!respuesta) return <CargandoFichas etiqueta="Buscando qué hay libre" cantidad={2} />;
  if (!respuesta.ok) {
    return (
      <Aviso tono="peligro" titulo="No pudimos consultar los precios">
        <p>{detalleFallo(respuesta.error)} Lo que elegiste sigue aquí.</p>
        <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={reintentar}>
          Reintentar
        </Boton>
      </Aviso>
    );
  }
  const disponibles = ofrecibles(respuesta.valor);
  if (disponibles.length === 0)
    return <NoHay {...datos} cotizacion={respuesta.valor} personas={datos.borrador.personas} />;
  return <Opciones {...datos} disponibles={disponibles} cotizacion={respuesta.valor} />;
}

type ConCotizacion = Omit<PropiedadesSeccionTipo, 'cotizacion' | 'conFechas'> & {
  readonly cotizacion: Cotizacion;
};

function Opciones({
  borrador,
  elegido,
  error,
  cotizacion,
  disponibles,
  alCambiar,
}: ConCotizacion & { readonly disponibles: readonly TipoOfrecible[] }) {
  const perdido =
    borrador.tipoId !== null && !disponibles.some(({ tipoId }) => tipoId === borrador.tipoId)
      ? cotizacion.tipos.find(({ tipoId }) => tipoId === borrador.tipoId)
      : undefined;
  return (
    <>
      {perdido ? (
        <Aviso tono="advertencia" titulo={`Ya no puedes ofrecer: ${perdido.nombre}`}>
          {porQueNoSeOfrece(perdido)}. {elegido ? 'Elegimos la única que queda.' : 'Elige otra.'}
        </Aviso>
      ) : null}
      <OpcionesDetalladas
        titulo="Habitaciones disponibles"
        tituloOculto
        error={error}
        elegida={elegido?.tipoId ?? null}
        alElegir={(tipoId) => {
          alCambiar({ tipoId });
        }}
        opciones={disponibles.map(({ tipoId, nombre, capacidad, libres, total, tramos }) => ({
          valor: tipoId,
          titulo: nombre,
          detalle: `Hasta ${textoPersonas(capacidad)} · ${textoLibres(libres)}`,
          dato: textoDinero(total),
          detalleDato: textoPorNoche(tramos),
        }))}
      />
      <NoDisponibles tipos={noOfrecibles(cotizacion)} />
    </>
  );
}
