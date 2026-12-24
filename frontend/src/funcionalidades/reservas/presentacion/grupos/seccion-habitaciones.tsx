import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import { noOfrecibles } from '../../dominio/cotizacion';
import { leerEstadia } from '../../dominio/estadia';
import { MAXIMO_POR_ENVIO } from '../../dominio/grupo';
import { cuantasElegidas, type Eleccion, PERSONAS_BASE } from '../../dominio/lineas-grupo';
import type { Cotizacion } from '../../dominio/reserva';
import { NoDisponibles, NoHay } from '../no-hay-habitacion';
import { detalleFallo } from '../textos-precio';
import { FilaTipo } from './fila-tipo';
import type { VentaDeGrupo } from './use-vender-grupo';

export interface EnlacesDeVenta {
  /** null si no le corresponde: se le dice a quién pedirlo. */
  readonly enlaceHabitaciones: ReactNode;
  readonly enlaceTarifas: ReactNode;
  /** A reservar una sola; null si se agrega a un grupo. */
  readonly enlaceUnaSola: ReactNode;
}

/** Cuántas de cada tipo y con cuántas personas. */
export function SeccionHabitaciones({
  grupo,
  enlaceUnaSola,
  ...enlaces
}: EnlacesDeVenta & { readonly grupo: VentaDeGrupo }) {
  const unaSola = cuantasElegidas(grupo.borrador.elecciones) === 1;
  return (
    <SeccionFormulario titulo="¿Qué habitaciones?">
      <GrupoCampos
        titulo="Habitaciones disponibles"
        tituloOculto
        error={grupo.errores.habitaciones}
      >
        <Contenido {...enlaces} grupo={grupo} />
      </GrupoCampos>
      {grupo.errores.habitaciones && unaSola ? enlaceUnaSola : null}
    </SeccionFormulario>
  );
}

function Contenido({
  grupo,
  ...enlaces
}: Omit<EnlacesDeVenta, 'enlaceUnaSola'> & { readonly grupo: VentaDeGrupo }) {
  const { borrador, venta, cambiar } = grupo;
  const { base, lineas, hoy, cotizaciones } = venta;
  const { respuesta } = cotizaciones.base;
  if (!leerEstadia(borrador, hoy)) {
    return <p className="text-texto-suave">Elige las fechas para ver qué hay libre.</p>;
  }
  if (!respuesta) return <CargandoFichas etiqueta="Buscando qué hay libre" cantidad={2} />;
  const reintentar = (
    <Boton
      variante="secundario"
      className="mt-3"
      cargando={cotizaciones.cargando}
      onClick={cotizaciones.reintentar}
    >
      Reintentar
    </Boton>
  );
  if (!respuesta.ok || !base) {
    return (
      <Aviso tono="peligro" titulo="No pudimos consultar los precios">
        <p>{respuesta.ok ? '' : detalleFallo(respuesta.error)} Lo que elegiste sigue aquí.</p>
        {reintentar}
      </Aviso>
    );
  }
  if (lineas.length === 0) {
    return <NoHay {...enlaces} cotizacion={base} personas={PERSONAS_BASE} alCambiar={cambiar} />;
  }
  return <Tipos grupo={grupo} base={base} reintentar={reintentar} />;
}

function Tipos({
  grupo: { borrador, venta, cambiar },
  base,
  reintentar,
}: {
  readonly grupo: VentaDeGrupo;
  readonly base: Cotizacion;
  readonly reintentar: ReactNode;
}) {
  const { elecciones, plan } = borrador;
  const { sinPrecio } = venta.cotizaciones;
  const elegidas = cuantasElegidas(elecciones);
  const elegir = (tipoId: string, eleccion: Eleccion | null) => {
    const otras = Object.entries(elecciones).filter(([id]) => id !== tipoId);
    cambiar({ elecciones: Object.fromEntries(eleccion ? [...otras, [tipoId, eleccion]] : otras) });
  };
  return (
    <div className="space-y-4">
      {venta.perdidas.map(({ tipoId, nombre }) => (
        <Aviso key={tipoId} tono="advertencia" titulo={`Ya no puedes ofrecer: ${nombre}`}>
          <Boton
            variante="secundario"
            onClick={() => {
              elegir(tipoId, null);
            }}
          >
            Quitar del grupo
          </Boton>
        </Aviso>
      ))}
      {sinPrecio.size > 0 ? (
        // Sin precio no se puede reservar: el botón trae hasta aquí.
        <div data-invalido="" tabIndex={-1} className="rounded-control">
          <Aviso tono="peligro" titulo="No pudimos consultar algunos precios">
            <p>Lo que elegiste sigue aquí.</p>
            {reintentar}
          </Aviso>
        </div>
      ) : null}
      <ul aria-label="Tipos de habitación" className="grid gap-3">
        {venta.lineas.map((linea) => (
          <FilaTipo
            key={linea.tipoId}
            {...{ linea, plan, elegidas }}
            sinPrecio={sinPrecio.has(linea.personas)}
            alCambiar={(eleccion) => {
              elegir(linea.tipoId, eleccion);
            }}
          />
        ))}
      </ul>
      {elegidas >= MAXIMO_POR_ENVIO ? (
        <p role="status" className="text-texto-suave">
          Van {MAXIMO_POR_ENVIO}, el máximo de una vez. Las demás se agregan después al grupo.
        </p>
      ) : null}
      <NoDisponibles tipos={noOfrecibles(base)} />
    </div>
  );
}
