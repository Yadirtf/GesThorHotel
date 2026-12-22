import { leerTelefono } from '@gesthor/dominio';
import { useEffect, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Huesped } from '../dominio/huespedes';
import { AvisoDeFallo, ResumenDeEnvio } from './aviso-error-huespedes';
import { CamposHuesped } from './campos-huesped';
import type { AutorizacionLista } from './con-autorizacion';
import { PreguntaAutorizacion } from './pregunta-autorizacion';
import { useNumeroBuscado } from './use-huespedes';
import { useRegistro } from './use-registro';

export type EstadoRegistro = 'cerrado' | 'abierto' | 'guardando';

interface PropiedadesRegistroEnSitio {
  readonly autorizacion: AutorizacionLista;
  readonly claseEnlace: string;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (huesped: Huesped) => void;
  readonly alNoAutorizar: () => void;
  readonly alBuscar: () => void;
  /** Mientras se guarda no se toma otro camino: la ficha quedaría sin que nadie lo sepa. */
  readonly alEstado: (estado: EstadoRegistro) => void;
}

/** Registrar a quien no está sin salir de la tarea: si se buscó por celular, el documento se pide al llegar. */
export function RegistroEnSitio({
  autorizacion,
  claseEnlace,
  alPendiente,
  alGuardar,
  alNoAutorizar,
  alBuscar,
  alEstado,
}: PropiedadesRegistroEnSitio) {
  const buscado = useNumeroBuscado();
  const [porCelular] = useState(() => leerTelefono(buscado.leer()) !== null);
  const { refFormulario, escrito, errores, accion, cambiar, alSalir, enviar } = useRegistro(
    autorizacion,
    { alPendiente, alGuardar },
  );
  const guardando = accion.isPending;
  useAvisosAlCerrar({ guardando, alEstado, alPendiente });
  const buscarSuFicha = () => {
    buscado.poner((escrito.numero || escrito.telefono).trim());
    alBuscar();
  };
  return (
    <ZonaEnfocada className="space-y-5">
      <h3 className="font-titulo text-subtitulo font-semibold">Registrar huésped</h3>
      <AvisoDeFallo
        resultado={accion.data}
        clave={accion.submittedAt}
        conFormulario
        enlaceFicha={() => (
          <Boton variante="secundario" onClick={buscarSuFicha}>
            Buscar su ficha
          </Boton>
        )}
      />
      <ResumenDeEnvio resultado={accion.data} errores={errores} formulario={refFormulario} />
      <form
        ref={refFormulario}
        noValidate
        autoComplete="off"
        onSubmit={enviar}
        className="space-y-5"
      >
        <CamposHuesped
          {...{ escrito, errores, alSalir }}
          pideDocumento={!porCelular || Boolean(errores['documento.numero'])}
          alCambiar={cambiar}
        />
        <PreguntaAutorizacion
          {...{ escrito, errores, claseEnlace }}
          texto={autorizacion.texto}
          telefono={escrito.telefono}
          alCambiar={cambiar}
        />
        <Botones guardando={guardando} alNoAutorizar={alNoAutorizar} />
      </form>
    </ZonaEnfocada>
  );
}

/** Dice mientras se guarda; al cerrarse, ni se guarda ni queda nada pendiente. */
function useAvisosAlCerrar({
  guardando,
  alEstado,
  alPendiente,
}: Pick<PropiedadesRegistroEnSitio, 'alEstado' | 'alPendiente'> & {
  readonly guardando: boolean;
}) {
  useEffect(() => {
    alEstado(guardando ? 'guardando' : 'abierto');
  }, [guardando, alEstado]);
  useEffect(
    () => () => {
      alEstado('cerrado');
      alPendiente(false);
    },
    [alEstado, alPendiente],
  );
}

function Botones({
  guardando,
  alNoAutorizar,
}: {
  readonly guardando: boolean;
  readonly alNoAutorizar: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <Boton type="submit" cargando={guardando}>
        {guardando ? 'Guardando…' : 'Guardar huésped'}
      </Boton>
      <Boton
        variante="secundario"
        className="h-auto max-w-full whitespace-normal"
        disabled={guardando}
        onClick={alNoAutorizar}
      >
        No autoriza: reservar sin sus datos
      </Boton>
    </div>
  );
}
