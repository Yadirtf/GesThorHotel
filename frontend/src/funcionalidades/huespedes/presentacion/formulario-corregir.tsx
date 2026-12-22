import { type ReactNode, type SyntheticEvent, useState } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { DocumentoOculto, Huesped } from '../dominio/huespedes';
import { type HuespedEscrito, validarHuesped } from '../dominio/validar-huesped';
import { AvisoDeFallo, erroresDe } from './aviso-error-huespedes';
import { CamposHuesped } from './campos-huesped';
import { useCasosHuespedes } from './contexto-huespedes';
import { textoDocumento, textoTelefono } from './textos-huespedes';
import { useAccionHuesped } from './use-huespedes';

interface PropiedadesFormulario {
  readonly ficha: Huesped;
  readonly enlaceFicha: (huespedId: string, texto: string) => ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (huesped: Huesped) => void;
}

function useCorreccion({
  ficha,
  alPendiente,
  alGuardar,
}: Omit<PropiedadesFormulario, 'enlaceFicha'>) {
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
      const r = validarHuesped(e, { conDocumento: ficha.documento !== null });
      return r.ok ? {} : r.error;
    },
    alPendiente,
  });
  const accion = useAccionHuesped((e: HuespedEscrito) => casos.corregir(ficha, e), ficha.huespedId);
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    olvidarRevision();
    accion.mutate(formulario.escrito, {
      onSuccess: (r) => {
        marcar(erroresDe(r));
        if (r.ok) alGuardar(r.valor);
      },
    });
  };
  return {
    ...formulario,
    accion,
    enviar,
    cambiar: (cambio: Partial<HuespedEscrito>, campos: readonly string[]) => {
      cambiar((previo) => ({ ...previo, ...cambio }), campos);
    },
  };
}

/** El número guardado no se trae para corregirlo: se deja como está o se escribe el nuevo. */
export function FormularioCorregir({ enlaceFicha, ...datos }: PropiedadesFormulario) {
  const { documento } = datos.ficha;
  const [otroDocumento, setOtroDocumento] = useState(false);
  const { refFormulario, escrito, errores, accion, cambiar, alSalir, enviar } =
    useCorreccion(datos);
  return (
    <Tarjeta aria-label="Datos del huésped" className="space-y-6 pb-0">
      <AvisoDeFallo
        resultado={accion.data}
        clave={accion.submittedAt}
        conFormulario
        enlaceFicha={enlaceFicha}
      />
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
            documento && !otroDocumento ? (
              <DocumentoGuardado
                documento={documento}
                alCambiar={() => {
                  setOtroDocumento(true);
                }}
              />
            ) : undefined
          }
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

function DocumentoGuardado({
  documento,
  alCambiar,
}: {
  readonly documento: DocumentoOculto;
  readonly alCambiar: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p>{textoDocumento(documento)}</p>
      <Boton variante="secundario" onClick={alCambiar}>
        Cambiar documento
      </Boton>
    </div>
  );
}
