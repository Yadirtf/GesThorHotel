import { type ReactNode, useRef } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { type OpcionDetallada, OpcionesDetalladas } from '@/compartido/ui/opciones-detalladas';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Borrador } from '../dominio/borrador';
import { habitacionDe } from '../dominio/borrador';
import { conPlan, noOfrecibles, ofrecibles, type TipoOfrecible } from '../dominio/cotizacion';
import type { Cotizacion } from '../dominio/reserva';
import { HabitacionDelCalendario } from './habitacion-del-calendario';
import { NoDisponibles, NoHay } from './no-hay-habitacion';
import { detalleFallo, porQueNoSeOfrece, textoLibres, textoPorNoche } from './textos-precio';
import type { useCotizacion } from './use-cotizacion';

export interface PropiedadesSeccionTipo {
  readonly borrador: Borrador;
  /** La elegida, con su total normal. */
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
  const resultado = useRef<HTMLDivElement>(null);
  return (
    <SeccionFormulario titulo="¿Qué habitación?">
      <div
        ref={resultado}
        role="group"
        aria-label="Lo que hay libre"
        tabIndex={-1}
        className="scroll-mt-24 space-y-5 outline-none"
      >
        <Contenido
          {...datos}
          alCambiar={(cambio) => {
            datos.alCambiar(cambio);
            // El botón que cambia las fechas desaparece con ellas: el foco se queda donde saldrá lo nuevo.
            if ('salida' in cambio) resultado.current?.focus();
          }}
        />
      </div>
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
      <SinOpciones error={datos.error}>
        <Aviso tono="peligro" titulo="No pudimos consultar los precios">
          <p>{detalleFallo(respuesta.error)} Lo que elegiste sigue aquí.</p>
          <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={reintentar}>
            Reintentar
          </Boton>
        </Aviso>
      </SinOpciones>
    );
  }
  const disponibles = ofrecibles(respuesta.valor);
  if (disponibles.length === 0) {
    return (
      <SinOpciones error={datos.error}>
        <NoHay {...datos} cotizacion={respuesta.valor} personas={datos.borrador.personas} />
      </SinOpciones>
    );
  }
  return <Opciones {...datos} disponibles={disponibles} cotizacion={respuesta.valor} />;
}

/** No hay qué elegir, pero al tocar «Crear reserva» también se dice por qué no sigue, y recibe el foco. */
function SinOpciones({
  error,
  children,
}: {
  readonly error: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <GrupoCampos titulo="Habitaciones disponibles" tituloOculto error={error}>
      {children}
    </GrupoCampos>
  );
}

/** Con un plan, el total que se dice es el suyo; el normal queda al lado para comparar. */
function opcionDe(tipo: TipoOfrecible, plan: Borrador['plan']): OpcionDetallada {
  const { tipoId, nombre, capacidad, libres, total, tramos } = tipo;
  const elPlan = plan && conPlan(tipo, plan);
  return {
    valor: tipoId,
    titulo: nombre,
    detalle: `Hasta ${textoPersonas(capacidad)} · ${textoLibres(libres)}`,
    dato: textoDinero(elPlan ? elPlan.total : total),
    detalleDato: elPlan ? `Normal: ${textoDinero(total)}` : textoPorNoche(tramos),
  };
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
          alCambiar({ tipoId, habitacion: habitacionDe(borrador, { tipoId }) });
        }}
        opciones={disponibles.map((tipo) => opcionDe(tipo, borrador.plan))}
      />
      <HabitacionDelCalendario
        habitacion={habitacionDe(borrador, elegido)}
        alSoltar={() => {
          alCambiar({ habitacion: null });
        }}
      />
      <NoDisponibles tipos={noOfrecibles(cotizacion)} />
    </>
  );
}
