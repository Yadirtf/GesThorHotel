import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { Contador } from '@/compartido/ui/contador';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import { MAXIMO_APARTADAS } from '../../dominio/apartadas';
import { apartables, totalPorApartar } from '../../dominio/borrador-apartar';
import { PERSONAS_BASE } from '../../dominio/lineas-grupo';
import type { Cotizacion, TipoCotizado } from '../../dominio/reserva';
import { NoHay } from '../no-hay-habitacion';
import { detalleFallo, textoLibres } from '../textos-precio';
import type { PorApartar } from './use-apartar';

export interface EnlacesDeApartar {
  /** null si no le corresponde: se le dice a quién pedirlo. */
  readonly enlaceHabitaciones: ReactNode;
  readonly enlaceTarifas: ReactNode;
}

/** Cuántas de cada tipo. Ni personas ni precio: eso se define cuando confirmen. */
export function SeccionQueApartar({
  porApartar,
  ...enlaces
}: EnlacesDeApartar & { readonly porApartar: PorApartar }) {
  return (
    <SeccionFormulario titulo="¿Qué habitaciones?">
      <GrupoCampos
        titulo="Habitaciones disponibles"
        tituloOculto
        error={porApartar.errores.habitaciones}
      >
        <Contenido {...enlaces} porApartar={porApartar} />
      </GrupoCampos>
    </SeccionFormulario>
  );
}

function Contenido({
  porApartar,
  ...enlaces
}: EnlacesDeApartar & { readonly porApartar: PorApartar }) {
  const { estadia, consulta, cotizacion, cambiar } = porApartar;
  const { respuesta } = consulta;
  if (!estadia) {
    return <p className="text-texto-suave">Elige las fechas para ver qué hay libre.</p>;
  }
  if (!respuesta) return <CargandoFichas etiqueta="Buscando qué hay libre" cantidad={2} />;
  if (!respuesta.ok || !cotizacion) {
    return (
      <Aviso tono="peligro" titulo="No pudimos consultar qué hay libre">
        <p>{respuesta.ok ? '' : detalleFallo(respuesta.error)} Lo que elegiste sigue aquí.</p>
        <Boton
          variante="secundario"
          className="mt-3"
          cargando={consulta.cargando}
          onClick={consulta.reintentar}
        >
          Reintentar
        </Boton>
      </Aviso>
    );
  }
  if (apartables(cotizacion).length === 0) {
    return (
      <NoHay {...enlaces} cotizacion={cotizacion} personas={PERSONAS_BASE} alCambiar={cambiar} />
    );
  }
  return <Tipos porApartar={porApartar} cotizacion={cotizacion} />;
}

function Tipos({
  porApartar: { borrador, faltan, ajustar, cambiar },
  cotizacion,
}: {
  readonly porApartar: PorApartar;
  readonly cotizacion: Cotizacion;
}) {
  const total = totalPorApartar(borrador);
  return (
    <div className="space-y-4">
      {faltan.length > 0 ? (
        <Aviso tono="advertencia" titulo="Ya no alcanzan">
          <ul className="font-medium">
            {faltan.map(({ tipoId, nombre, libres, pedidas }) => (
              <li key={tipoId}>
                {nombre}: {libres === 0 ? 'no quedan' : textoLibres(libres).toLowerCase()} y
                elegiste {pedidas}
              </li>
            ))}
          </ul>
          <Boton variante="secundario" className="mt-3" onClick={ajustar}>
            Ajustar a lo que queda
          </Boton>
        </Aviso>
      ) : null}
      <ul aria-label="Tipos de habitación" className="grid gap-3">
        {apartables(cotizacion).map((tipo) => (
          <Fila
            key={tipo.tipoId}
            tipo={tipo}
            cantidad={borrador.cuantas[tipo.tipoId] ?? 0}
            cupo={MAXIMO_APARTADAS - total}
            alCambiar={(n) => {
              cambiar({ cuantas: { ...borrador.cuantas, [tipo.tipoId]: n } });
            }}
          />
        ))}
      </ul>
      {total >= MAXIMO_APARTADAS ? (
        <p role="status" className="text-texto-suave">
          Van {MAXIMO_APARTADAS}, el máximo de una vez. Las demás se apartan después para el mismo
          grupo.
        </p>
      ) : null}
    </div>
  );
}

const Fila = ({
  tipo: { nombre, capacidad, libres, problema },
  cantidad,
  cupo,
  alCambiar,
}: {
  readonly tipo: TipoCotizado;
  readonly cantidad: number;
  /** Cuántas más caben en este pedido. */
  readonly cupo: number;
  readonly alCambiar: (n: number) => void;
}) => (
  <li className="space-y-3 rounded-control border border-borde-control bg-superficie p-3">
    <div>
      <p className="font-semibold break-words">{nombre}</p>
      <p className="text-texto-suave">
        Hasta {textoPersonas(capacidad)} · {textoLibres(libres)}
      </p>
      {problema === 'sin-precio' ? (
        <p className="text-detalle text-texto-suave">
          Aún no tiene precio para esas noches. Hará falta cuando confirmen.
        </p>
      ) : null}
    </div>
    <Contador
      etiqueta="Habitaciones"
      de={nombre}
      cantidad={cantidad}
      maximo={Math.min(libres, cantidad + cupo)}
      alCambiar={alCambiar}
    />
  </li>
);
