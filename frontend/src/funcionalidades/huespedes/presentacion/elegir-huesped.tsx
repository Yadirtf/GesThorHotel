import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { nombreCompleto } from '../dominio/huespedes';
import { ConAutorizacion } from './con-autorizacion';
import { FormularioBusqueda } from './formulario-busqueda';
import { RegistroEnSitio } from './registro-en-sitio';
import { ResultadosBusqueda } from './resultados-busqueda';
import { useBusqueda } from './use-busqueda';
import { useNumeroBuscado } from './use-huespedes';

export interface HuespedElegido {
  readonly huespedId: string;
  readonly nombre: string;
}

export interface PropiedadesElegirHuesped {
  readonly elegido: HuespedElegido | null;
  /** No autorizó sus datos: se sigue sin ellos. */
  readonly sinDatos: boolean;
  /** Solo para el dueño: el camino a poner el contacto que exige la autorización. */
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
  /** null: vuelve a no haber nadie. */
  readonly alElegir: (huesped: HuespedElegido | null) => void;
  readonly alSeguirSinDatos: () => void;
  /** Hay una ficha a medio llenar. */
  readonly alPendiente: (pendiente: boolean) => void;
}

/**
 * Quién se hospeda, sin salir de la tarea donde se necesita: se busca, se registra ahí mismo si es nuevo, o se sigue
 * sin sus datos si no los autoriza.
 */
export function ElegirHuesped({ elegido, sinDatos, ...resto }: PropiedadesElegirHuesped) {
  const [hizoAlgo, setHizoAlgo] = useState(false);
  const cambiar = (
    <Boton
      variante="secundario"
      onClick={() => {
        setHizoAlgo(true);
        resto.alElegir(null);
      }}
    >
      {elegido ? 'Cambiar' : 'Buscar al huésped'}
    </Boton>
  );
  if (elegido || sinDatos) {
    const ficha = (
      <ListaFichas etiqueta="Huésped de la reserva">
        <Ficha
          titulo={elegido?.nombre ?? 'Sin datos del huésped'}
          detalles={
            elegido
              ? []
              : ['Al confirmar saldrá un número de reserva: dáselo, con él la encontrarán.']
          }
          accion={cambiar}
        />
      </ListaFichas>
    );
    // Al volver a la pantalla ya estaba elegido: no se le quita el foco a nada.
    return hizoAlgo ? <ZonaEnfocada>{ficha}</ZonaEnfocada> : ficha;
  }
  return (
    <Buscar
      {...resto}
      enfocar={hizoAlgo}
      alHacerAlgo={() => {
        setHizoAlgo(true);
      }}
    />
  );
}

function Buscar({
  enfocar,
  alHacerAlgo,
  enlaceContacto,
  claseEnlace,
  alElegir,
  alSeguirSinDatos,
  alPendiente,
}: Omit<PropiedadesElegirHuesped, 'elegido' | 'sinDatos'> & {
  readonly enfocar: boolean;
  readonly alHacerAlgo: () => void;
}) {
  const buscado = useNumeroBuscado();
  const [registrando, setRegistrando] = useState(false);
  const elegir = (huesped: HuespedElegido) => {
    buscado.poner('');
    alHacerAlgo();
    alElegir(huesped);
  };
  const seguirSinDatos = () => {
    buscado.poner('');
    alHacerAlgo();
    alSeguirSinDatos();
  };
  if (registrando) {
    const volver = () => {
      alHacerAlgo();
      setRegistrando(false);
    };
    return (
      <div className="space-y-5">
        <ConAutorizacion enlaceContacto={enlaceContacto}>
          {(autorizacion) => (
            <RegistroEnSitio
              {...{ autorizacion, claseEnlace, alPendiente }}
              alNoAutorizar={seguirSinDatos}
              alBuscar={volver}
              alGuardar={(h) => {
                elegir({ huespedId: h.huespedId, nombre: nombreCompleto(h) });
              }}
            />
          )}
        </ConAutorizacion>
        <Salidas alVolver={volver} alSeguirSinDatos={seguirSinDatos} />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Buscador
        enfocar={enfocar}
        alElegir={elegir}
        alRegistrar={() => {
          setRegistrando(true);
        }}
      />
      <Salidas alSeguirSinDatos={seguirSinDatos} />
    </div>
  );
}

function Salidas({
  alVolver,
  alSeguirSinDatos,
}: {
  readonly alVolver?: () => void;
  readonly alSeguirSinDatos: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      {alVolver ? (
        <Boton variante="fantasma" onClick={alVolver}>
          Buscar otro huésped
        </Boton>
      ) : null}
      <Boton variante="fantasma" onClick={alSeguirSinDatos}>
        Reservar sin sus datos
      </Boton>
    </div>
  );
}

function Buscador({
  enfocar,
  alElegir,
  alRegistrar,
}: {
  readonly enfocar: boolean;
  readonly alElegir: (huesped: HuespedElegido) => void;
  readonly alRegistrar: () => void;
}) {
  const busqueda = useBusqueda({
    sirve: ({ estado }) => estado === 'otorgada',
    alEncontrar: (h) => {
      alElegir({ huespedId: h.huespedId, nombre: nombreCompleto(h) });
    },
  });
  return (
    <>
      <FormularioBusqueda busqueda={busqueda} autoFocus={enfocar} secundario />
      {busqueda.encontrados ? (
        <ResultadosBusqueda
          key={busqueda.envio}
          encontrados={busqueda.encontrados}
          enlaceNuevo={(texto) => (
            <Boton variante="secundario" onClick={alRegistrar}>
              {texto}
            </Boton>
          )}
          enlaceFicha={(huespedId, nombre, estado) =>
            estado === 'otorgada' ? (
              <Boton
                variante="secundario"
                aria-label={`Es esta persona: ${nombre}`}
                onClick={() => {
                  alElegir({ huespedId, nombre });
                }}
              >
                Es esta persona
              </Boton>
            ) : null
          }
        />
      ) : null}
    </>
  );
}
