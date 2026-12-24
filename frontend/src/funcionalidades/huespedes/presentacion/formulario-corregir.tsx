import { type ReactNode, type SyntheticEvent, useState } from 'react';

import { textoTelefono } from '@/compartido/dominio/textos-contacto';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { DocumentoOculto, Huesped } from '../dominio/huespedes';
import { type HuespedEscrito, validarHuesped } from '../dominio/validar-huesped';
import { ResumenDeEnvio, AvisoDeFallo, erroresDe } from './aviso-error-huespedes';
import { CamposHuesped } from './campos-huesped';
import { useCasosHuespedes } from './contexto-huespedes';
import { textoDocumento } from './textos-huespedes';
import { useAccionHuesped } from './use-huespedes';

interface PropiedadesFormulario {
  readonly ficha: Huesped;
  readonly enlaceFicha: (huespedId: string, texto: string) => ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  /** `cambio`: false si no había nada distinto que guardar. */
  readonly alGuardar: (cambio: boolean) => void;
}

function useCorreccion({
  ficha,
  alPendiente,
  alGuardar,
}: Omit<PropiedadesFormulario, 'enlaceFicha'>) {
  // La que se abrió: si alguien la cambia entretanto, se guarda solo lo que se tocó aquí.
  const [abierta] = useState(ficha);
  const [cambiando, setCambiando] = useState(false);
  const casos = useCasosHuespedes();
  const { olvidarRevision, marcar, cambiar, ...formulario } = useCamposFormulario<HuespedEscrito>({
    inicial: () => ({
      nombres: ficha.nombres,
      apellidos: ficha.apellidos ?? '',
      tipoDocumento: '',
      numero: '',
      telefono: ficha.telefono ? textoTelefono(ficha.telefono) : '',
    }),
    validar: (e) => {
      const r = validarHuesped(e, { conDocumento: abierta.documento !== null, cambiando });
      return r.ok ? {} : r.error;
    },
    alPendiente,
  });
  const accion = useAccionHuesped(
    (e: HuespedEscrito) => casos.corregir(abierta, e, { version: ficha.version, cambiando }),
    { huespedId: ficha.huespedId },
  );
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    olvidarRevision();
    accion.mutate(formulario.escrito, {
      onSuccess: (r) => {
        marcar(erroresDe(r));
        if (r.ok) alGuardar(r.valor !== abierta);
      },
    });
  };
  const poner = (cambio: Partial<HuespedEscrito>, campos: readonly string[]) => {
    cambiar((previo) => ({ ...previo, ...cambio }), campos);
  };
  return {
    ...formulario,
    accion,
    enviar,
    cambiar: poner,
    cambiando,
    cambiarDocumento: (si: boolean) => {
      poner({ tipoDocumento: '', numero: '' }, ['documento.tipo', 'documento.numero']);
      setCambiando(si);
    },
  };
}

/** El número guardado no se trae para corregirlo: se deja como está o se escribe el nuevo. */
export function FormularioCorregir({ enlaceFicha, ...datos }: PropiedadesFormulario) {
  const { documento } = datos.ficha;
  const correccion = useCorreccion(datos);
  const { refFormulario, escrito, errores, accion, cambiar, alSalir, enviar } = correccion;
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
        className="space-y-6"
      >
        <CamposHuesped
          escrito={escrito}
          errores={errores}
          documentoGuardado={
            documento ? (
              <DocumentoGuardado
                documento={documento}
                cambiando={correccion.cambiando}
                alCambiar={correccion.cambiarDocumento}
              />
            ) : undefined
          }
          pideDocumento={!documento || correccion.cambiando}
          enfocarDocumento={correccion.cambiando}
          alCambiar={cambiar}
          alSalir={alSalir}
        />
        <BarraAcciones fija className="pb-(--relleno-tarjeta)">
          <Boton type="submit" className="flex-1 sm:flex-none" cargando={accion.isPending}>
            {accion.isPending ? 'Guardando…' : 'Guardar cambios'}
          </Boton>
        </BarraAcciones>
      </form>
    </Tarjeta>
  );
}

/** Lo que tiene guardado, y el botón para escribir otro o arrepentirse. */
function DocumentoGuardado({
  documento,
  cambiando,
  alCambiar,
}: {
  readonly documento: DocumentoOculto;
  readonly cambiando: boolean;
  readonly alCambiar: (cambiando: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p>
        {cambiando ? 'Tenía: ' : ''}
        {textoDocumento(documento)}
      </p>
      <Boton
        variante="secundario"
        onClick={() => {
          alCambiar(!cambiando);
        }}
      >
        {cambiando ? 'Dejar el que tenía' : 'Cambiar documento'}
      </Boton>
    </div>
  );
}
