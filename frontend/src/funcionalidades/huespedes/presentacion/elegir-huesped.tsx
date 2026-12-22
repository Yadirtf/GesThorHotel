import { type ReactNode, useCallback, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { nombreCompleto } from '../dominio/huespedes';
import { BuscarParaElegir } from './buscar-para-elegir';
import { ConAutorizacion } from './con-autorizacion';
import { type EstadoRegistro, RegistroEnSitio } from './registro-en-sitio';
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
    return (
      <Registrar
        {...{ enlaceContacto, claseEnlace, alPendiente }}
        alElegir={elegir}
        alSeguirSinDatos={seguirSinDatos}
        alVolver={() => {
          alHacerAlgo();
          setRegistrando(false);
        }}
      />
    );
  }
  return (
    <div className="space-y-5">
      <BuscarParaElegir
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

const PREGUNTA = 'Se borrará lo que escribiste de este huésped. ¿Buscar otro?';

function Registrar({
  enlaceContacto,
  claseEnlace,
  alPendiente,
  alElegir,
  alSeguirSinDatos,
  alVolver,
}: Omit<PropiedadesElegirHuesped, 'elegido' | 'sinDatos' | 'alElegir'> & {
  readonly alElegir: (huesped: HuespedElegido) => void;
  readonly alVolver: () => void;
}) {
  const [estado, setEstado] = useState<EstadoRegistro>('cerrado');
  const [pendiente, setPendiente] = useState(false);
  const avisar = useCallback(
    (hay: boolean) => {
      setPendiente(hay);
      alPendiente(hay);
    },
    [alPendiente],
  );
  return (
    <div className="space-y-5">
      <ConAutorizacion enlaceContacto={enlaceContacto}>
        {(autorizacion) => (
          <RegistroEnSitio
            {...{ autorizacion, claseEnlace }}
            alPendiente={avisar}
            alNoAutorizar={alSeguirSinDatos}
            alBuscar={alVolver}
            alEstado={setEstado}
            alGuardar={(h) => {
              alElegir({ huespedId: h.huespedId, nombre: nombreCompleto(h) });
            }}
          />
        )}
      </ConAutorizacion>
      <Salidas
        ocupado={estado === 'guardando'}
        alVolver={() => {
          if (!pendiente || window.confirm(PREGUNTA)) alVolver();
        }}
        // Con el formulario a la vista, esa salida es su «No autoriza».
        alSeguirSinDatos={estado === 'cerrado' ? alSeguirSinDatos : undefined}
      />
    </div>
  );
}

function Salidas({
  ocupado = false,
  alVolver,
  alSeguirSinDatos,
}: {
  readonly ocupado?: boolean;
  readonly alVolver?: () => void;
  readonly alSeguirSinDatos: (() => void) | undefined;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      {alVolver ? (
        <Boton variante="fantasma" disabled={ocupado} onClick={alVolver}>
          Buscar otro huésped
        </Boton>
      ) : null}
      {alSeguirSinDatos ? (
        <Boton
          variante="fantasma"
          className="h-auto max-w-full whitespace-normal"
          disabled={ocupado}
          onClick={alSeguirSinDatos}
        >
          Reservar sin sus datos
        </Boton>
      ) : null}
    </div>
  );
}
