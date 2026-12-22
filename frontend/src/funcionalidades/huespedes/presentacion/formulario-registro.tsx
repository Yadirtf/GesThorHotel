import { type ReactNode, useState } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Huesped } from '../dominio/huespedes';
import { ResumenDeEnvio, AvisoDeFallo } from './aviso-error-huespedes';
import { CamposHuesped } from './campos-huesped';
import type { AutorizacionLista } from './con-autorizacion';
import { PreguntaAutorizacion } from './pregunta-autorizacion';
import { useRegistro } from './use-registro';

interface PropiedadesRegistro {
  readonly autorizacion: AutorizacionLista;
  readonly enlaceBuscar: ReactNode;
  readonly enlaceFicha: (huespedId: string, texto: string) => ReactNode;
  readonly claseEnlace: string;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (huesped: Huesped) => void;
}

/** Los datos y el permiso van juntos: sin un sí, no se guarda nada. */
export function FormularioRegistro({ enlaceBuscar, enlaceFicha, ...datos }: PropiedadesRegistro) {
  const { refFormulario, escrito, errores, accion, cambiar, alSalir, olvidarRespuesta, enviar } =
    useRegistro(datos.autorizacion, datos);
  const [noAutoriza, setNoAutoriza] = useState(false);
  const [otraVez, setOtraVez] = useState(false);
  if (noAutoriza) {
    return (
      <NoGuardamos
        enlaceBuscar={enlaceBuscar}
        alVolver={() => {
          setNoAutoriza(false);
          setOtraVez(true);
        }}
      />
    );
  }
  return (
    <Tarjeta aria-label="Datos del huésped" className="space-y-6 pb-0">
      <AvisoDeFallo
        resultado={accion.data}
        clave={accion.submittedAt}
        conFormulario
        enlaceFicha={enlaceFicha}
      />
      <ResumenDeEnvio resultado={accion.data} errores={errores} formulario={refFormulario} />
      <form
        ref={refFormulario}
        noValidate
        autoComplete="off"
        onSubmit={enviar}
        className="space-y-8"
      >
        <SeccionesRegistro
          autorizacion={datos.autorizacion}
          claseEnlace={datos.claseEnlace}
          {...{ escrito, errores, cambiar, alSalir, otraVez }}
        />
        <BarraAcciones fija className="pb-(--relleno-tarjeta)">
          <Boton
            variante="secundario"
            onClick={() => {
              olvidarRespuesta();
              setNoAutoriza(true);
            }}
          >
            No autoriza
          </Boton>
          <Boton type="submit" className="flex-1 sm:flex-none" cargando={accion.isPending}>
            {accion.isPending ? 'Guardando…' : 'Guardar huésped'}
          </Boton>
        </BarraAcciones>
      </form>
    </Tarjeta>
  );
}

function SeccionesRegistro({
  autorizacion,
  escrito,
  errores,
  claseEnlace,
  cambiar,
  alSalir,
  otraVez,
}: Pick<ReturnType<typeof useRegistro>, 'escrito' | 'errores' | 'cambiar' | 'alSalir'> & {
  readonly autorizacion: AutorizacionLista;
  readonly claseEnlace: string;
  /** Se le vuelve a preguntar: el foco va a la pregunta. */
  readonly otraVez: boolean;
}) {
  return (
    <>
      <SeccionFormulario
        numero={1}
        titulo="Quién es"
        descripcion="Escribe su documento o su celular: con uno basta para encontrarlo después."
      >
        <CamposHuesped escrito={escrito} errores={errores} alCambiar={cambiar} alSalir={alSalir} />
      </SeccionFormulario>
      <SeccionFormulario
        numero={2}
        titulo="Autorización"
        descripcion="La ley pide su permiso antes de guardar sus datos."
      >
        <PreguntaAutorizacion
          texto={autorizacion.texto}
          telefono={escrito.telefono}
          escrito={escrito}
          errores={errores}
          claseEnlace={claseEnlace}
          enfocar={otraVez}
          alCambiar={cambiar}
        />
      </SeccionFormulario>
    </>
  );
}

function NoGuardamos({
  enlaceBuscar,
  alVolver,
}: {
  readonly enlaceBuscar: ReactNode;
  readonly alVolver: () => void;
}) {
  return (
    <ZonaEnfocada>
      <EstadoVacio
        icono="escudo"
        titulo="No guardamos sus datos"
        descripcion="Sin su permiso no queda nada en el sistema. Lo que escribiste se borra al salir."
        accion={
          <div className="flex flex-wrap justify-center gap-3">
            <Boton variante="secundario" onClick={alVolver}>
              Volver a preguntarle
            </Boton>
            {enlaceBuscar}
          </div>
        }
      />
    </ZonaEnfocada>
  );
}
