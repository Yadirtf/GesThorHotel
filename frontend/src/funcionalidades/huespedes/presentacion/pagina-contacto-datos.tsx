import type { Resultado } from '@gesthor/dominio';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { AutorizacionDatos, ErrorHuespedes } from '../dominio/huespedes';
import { AvisoDeFallo, erroresDe } from './aviso-error-huespedes';
import { CargaFallida } from './carga-fallida';
import { useCasosHuespedes } from './contexto-huespedes';
import { TextoAutorizacion } from './pregunta-autorizacion';
import { textoTelefono } from './textos-huespedes';
import { useAutorizacion } from './use-huespedes';

export interface PropiedadesPaginaContactoDatos {
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: () => void;
}

/** El dueño dice a dónde escriben o llaman los huéspedes por sus datos. Va dentro del texto que se les lee. */
export function PaginaContactoDatos({
  enlaceVolver,
  ...formulario
}: PropiedadesPaginaContactoDatos) {
  const consulta = useAutorizacion();
  const { data } = consulta;
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        titulo="Contacto para datos personales"
        descripcion="Tus huéspedes lo verán al autorizar el uso de sus datos. Si preguntan por ellos, la ley te pide responder."
      />
      {data?.ok ? (
        <>
          <FormularioContacto autorizacion={data.valor} {...formulario} />
          {data.valor.texto ? (
            <Tarjeta aria-labelledby="titulo-texto" className="space-y-4">
              <h2 id="titulo-texto" className="font-titulo text-subtitulo font-semibold">
                Lo que se le lee al huésped
              </h2>
              <TextoAutorizacion texto={data.valor.texto} />
            </Tarjeta>
          ) : null}
        </>
      ) : data ? (
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando el contacto" cantidad={1} />
      )}
    </>
  );
}

interface Contacto {
  readonly correo: string;
  readonly telefono: string;
}
type PropiedadesFormulario = { readonly autorizacion: AutorizacionDatos } & Omit<
  PropiedadesPaginaContactoDatos,
  'enlaceVolver'
>;

function useContacto({
  autorizacion: { contacto },
  alPendiente,
  alGuardar,
}: PropiedadesFormulario) {
  const casos = useCasosHuespedes();
  const consultas = useQueryClient();
  const { marcar, ...formulario } = useCamposFormulario<Contacto>({
    inicial: () => ({
      correo: contacto?.correo ?? '',
      telefono: contacto ? textoTelefono(contacto.telefono) : '',
    }),
    validar: () => ({}),
    alPendiente,
  });
  const accion = useMutation({
    mutationFn: (c: Contacto): Promise<Resultado<AutorizacionDatos, ErrorHuespedes>> =>
      casos.definirContacto(c),
  });
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    accion.mutate(formulario.escrito, {
      onSuccess: (r) => {
        marcar(erroresDe(r));
        if (!r.ok) return;
        void consultas.invalidateQueries({ queryKey: ['huespedes', 'autorizacion'] });
        alGuardar();
      },
    });
  };
  return { ...formulario, accion, enviar };
}

function FormularioContacto(propiedades: PropiedadesFormulario) {
  const { refFormulario, escrito, errores, cambiar, accion, enviar } = useContacto(propiedades);
  return (
    <Tarjeta aria-label="Contacto" className="space-y-5">
      <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} conFormulario />
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-5">
        <Campo
          etiqueta="Correo"
          type="email"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          maxLength={254}
          aria-required
          value={escrito.correo}
          error={errores.correo}
          onChange={(e) => {
            cambiar((previo) => ({ ...previo, correo: e.target.value }), ['correo']);
          }}
        />
        <Campo
          etiqueta="Teléfono"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={25}
          aria-required
          ayuda="Celular o fijo del hotel. El fijo, con el 60 al comienzo."
          value={escrito.telefono}
          error={errores.telefono}
          onChange={(e) => {
            cambiar((previo) => ({ ...previo, telefono: e.target.value }), ['telefono']);
          }}
        />
        <Boton type="submit" className="w-full sm:w-auto" cargando={accion.isPending}>
          {accion.isPending ? 'Guardando…' : 'Guardar contacto'}
        </Boton>
      </form>
    </Tarjeta>
  );
}
