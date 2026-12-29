import { useCallback, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';

import type { DocumentoLeido } from '../dominio/documento-leido';
import { nombreCompleto } from '../dominio/huespedes';
import { ConAutorizacion } from './con-autorizacion';
import type { HuespedElegido, PropiedadesElegirHuesped } from './elegir-huesped';
import { type EstadoRegistro, RegistroEnSitio } from './registro-en-sitio';

const PREGUNTA = 'Se borrará lo que escribiste de este huésped. ¿Buscar otro?';

/** Uno nuevo, sin salir de la tarea donde se necesita. */
export function Registrar({
  leida,
  enlaceContacto,
  claseEnlace,
  alPendiente,
  alElegir,
  alSeguirSinDatos,
  alVolver,
}: Omit<PropiedadesElegirHuesped, 'elegido' | 'sinDatos' | 'alElegir'> & {
  readonly leida: DocumentoLeido | null;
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
            {...{ autorizacion, claseEnlace, leida }}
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

/** Los otros caminos cuando no se elige a nadie. */
export function Salidas({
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
          Seguir sin sus datos
        </Boton>
      ) : null}
    </div>
  );
}
