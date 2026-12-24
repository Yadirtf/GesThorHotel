import type { SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { Huesped } from '../dominio/huespedes';
import type { PermisoEscrito } from '../dominio/validar-huesped';
import { AvisoDeFallo, erroresDe } from './aviso-error-huespedes';
import type { AutorizacionLista } from './con-autorizacion';
import { useCasosHuespedes } from './contexto-huespedes';
import { PreguntaAutorizacion } from './pregunta-autorizacion';
import { useAccionHuesped } from './use-huespedes';

const TEXTOS = { guardar: 'Guardar autorización', cancelar: 'Cancelar' };
/** Sin validar al salir de cada campo ni avisar de lo pendiente. */
const OPCIONES = {
  inicial: (): PermisoEscrito => ({ canal: null, acepta: false }),
  validar: () => ({}),
  alPendiente: () => undefined,
};

/** Quien la había retirado, o aceptó un texto anterior, autoriza otra vez: el mismo texto y la misma pregunta que al registrarlo. */
export function NuevaAutorizacion({
  huesped,
  autorizacion,
  claseEnlace,
  textos = TEXTOS,
  enfocar = true,
  alCancelar,
  alLograr,
}: {
  readonly huesped: Huesped;
  readonly autorizacion: AutorizacionLista;
  readonly claseEnlace: string;
  readonly textos?: typeof TEXTOS;
  /** La pregunta toma el foco, si no lo tomó antes lo que la explica. */
  readonly enfocar?: boolean;
  readonly alCancelar: () => void;
  readonly alLograr: () => void;
}) {
  const casos = useCasosHuespedes();
  const { refFormulario, escrito, errores, cambiar, marcar } = useCamposFormulario(OPCIONES);
  const accion = useAccionHuesped(
    (permiso: PermisoEscrito) => casos.autorizar(huesped, permiso, autorizacion),
    { huespedId: huesped.huespedId, alLograr },
  );
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    accion.mutate(escrito, {
      onSuccess: (r) => {
        marcar(erroresDe(r));
        if (!r.ok && r.error.tipo === 'texto-viejo') {
          cambiar((previo) => ({ ...previo, acepta: false }), []);
        }
      },
    });
  };
  return (
    <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-5">
      <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} />
      <PreguntaAutorizacion
        texto={autorizacion.texto}
        telefono={null}
        enfocar={enfocar}
        escrito={escrito}
        errores={errores.telefono ? { ...errores, canal: SIN_CELULAR } : errores}
        claseEnlace={claseEnlace}
        alCambiar={(cambio, campos) => {
          cambiar((previo) => ({ ...previo, ...cambio }), campos);
        }}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
        <Boton variante="secundario" onClick={alCancelar}>
          {textos.cancelar}
        </Boton>
        <Boton type="submit" cargando={accion.isPending}>
          {accion.isPending ? 'Guardando…' : textos.guardar}
        </Boton>
      </div>
    </form>
  );
}

/** Aquí el celular no se ve ni se puede escribir: hay que autorizar por otro medio. */
const SIN_CELULAR = 'Su ficha no tiene celular: elige otra forma de autorizar.';
