import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { DocumentoLeido } from '../dominio/documento-leido';
import { BuscarParaElegir } from './buscar-para-elegir';
import { Registrar, Salidas } from './registrar-para-elegir';
import { useNumeroBuscado } from './use-huespedes';

export interface HuespedElegido {
  readonly huespedId: string;
  readonly nombre: string;
}

/** Cómo se nombra a la persona donde no se elige a quien se hospeda. */
export interface TextosElegir {
  readonly sinDatos: string;
  readonly buscar: string;
  readonly alConfirmar: string;
}
const DEL_HUESPED: TextosElegir = {
  sinDatos: 'Sin datos del huésped',
  buscar: 'Buscar al huésped',
  alConfirmar: 'Al confirmar saldrá un número de reserva: dáselo, con él la encontrarán.',
};

export interface PropiedadesElegirHuesped {
  readonly elegido: HuespedElegido | null;
  /** No autorizó sus datos: se sigue sin ellos. */
  readonly sinDatos: boolean;
  /** Solo para el dueño: el camino a poner el contacto que exige la autorización. */
  readonly enlaceContacto: ReactNode;
  readonly textos?: TextosElegir | undefined;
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
export function ElegirHuesped({
  elegido,
  sinDatos,
  textos = DEL_HUESPED,
  ...resto
}: PropiedadesElegirHuesped) {
  const [hizoAlgo, setHizoAlgo] = useState(false);
  const cambiar = (
    <Boton
      variante="secundario"
      onClick={() => {
        setHizoAlgo(true);
        resto.alElegir(null);
      }}
    >
      {elegido ? 'Cambiar' : textos.buscar}
    </Boton>
  );
  if (elegido || sinDatos) {
    const ficha = (
      <ListaFichas etiqueta="Huésped de la reserva">
        <Ficha
          titulo={elegido?.nombre ?? textos.sinDatos}
          detalles={elegido ? [] : [textos.alConfirmar]}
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
  const [registrando, setRegistrando] = useState<{ readonly leida: DocumentoLeido | null } | null>(
    null,
  );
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
        leida={registrando.leida}
        alElegir={elegir}
        alSeguirSinDatos={seguirSinDatos}
        alVolver={() => {
          alHacerAlgo();
          setRegistrando(null);
        }}
      />
    );
  }
  return (
    <div className="space-y-5">
      <BuscarParaElegir
        enfocar={enfocar}
        alElegir={elegir}
        alRegistrar={(leida) => {
          setRegistrando({ leida });
        }}
      />
      <Salidas alSeguirSinDatos={seguirSinDatos} />
    </div>
  );
}
