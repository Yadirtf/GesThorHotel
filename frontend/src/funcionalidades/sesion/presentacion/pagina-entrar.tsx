import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { CasillaReto } from '@/compartido/ui/casilla-reto';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { ErrorSesion, Perfil } from '../dominio/sesion';
import { useSesion } from './contexto-sesion';
import { avisoEntrada, TEXTO_ESPERANDO_RETO } from './textos-sesion';
import { useFormularioEntrar } from './use-formulario-entrar';
import type { useRetoEntrada } from './use-reto-entrada';

export interface PropiedadesPaginaEntrar {
  /** Correo ya escrito, por ejemplo al llegar desde el registro. */
  readonly identificadorInicial?: string;
  /** Qué hacer al entrar (la ruta lleva al inicio). */
  readonly alEntrar: (perfil: Perfil) => void;
  /** Lo que se ofrece debajo del formulario, como el enlace para registrar un hotel. */
  readonly pie?: ReactNode;
}

/**
 * Entrar con correo o usuario y contraseña. Pensada para el celular de recepción: dos campos y un botón. El
 * personal sin correo entra con el usuario corto que le dio su invitación (ana.centro).
 */
export function PaginaEntrar({
  identificadorInicial = '',
  alEntrar,
  pie,
}: PropiedadesPaginaEntrar) {
  const { sesion } = useSesion();
  const { formulario, enlazar, enviar, mutacion, reto } = useFormularioEntrar(
    identificadorInicial,
    alEntrar,
  );
  const error = mutacion.data && !mutacion.data.ok ? mutacion.data.error : null;
  const terminada = sesion.estado === 'anonima' && sesion.terminada;

  return (
    <div className="mx-auto max-w-md space-y-6 lg:pt-10">
      <EncabezadoPagina
        antetitulo="Bienvenido de nuevo"
        titulo="Entra a tu hotel"
        descripcion="Usa tu correo o tu usuario, y tu contraseña."
      />
      {error ? (
        <AvisoEntrada key={mutacion.submittedAt} error={error} formulario={formulario} />
      ) : terminada ? (
        <Aviso tono="info" titulo="Tu sesión terminó">
          <p>Por seguridad, vuelve a entrar.</p>
        </Aviso>
      ) : null}
      <Tarjeta aria-label="Entrar">
        <form ref={formulario} noValidate onSubmit={enviar} className="space-y-5">
          <Campo
            etiqueta="Correo o usuario"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus={identificadorInicial === ''}
            aria-required
            {...enlazar('identificador')}
          />
          <CampoContrasena
            etiqueta="Contraseña"
            autoComplete="current-password"
            autoFocus={identificadorInicial !== ''}
            aria-required
            {...enlazar('contrasena')}
          />
          <RetoEntrada reto={reto} />
          <Boton
            type="submit"
            className="w-full"
            cargando={mutacion.isPending || reto.reto.esperando}
          >
            {mutacion.isPending ? 'Entrando…' : reto.reto.esperando ? 'Verificando…' : 'Entrar'}
          </Boton>
        </form>
      </Tarjeta>
      {pie}
    </div>
  );
}

/**
 * La casilla de Turnstile, solo cuando la API la pidió por el tope de intentos de esa cuenta. Al aparecer se
 * lleva a la vista: con el teclado del celular abierto quedaría fuera de la pantalla.
 */
function RetoEntrada({ reto }: { readonly reto: ReturnType<typeof useRetoEntrada> }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const { reto: estado, visible } = reto;
  useEffect(() => {
    if (visible) contenedor.current?.scrollIntoView({ block: 'nearest' });
  }, [visible]);
  if (!visible || !estado.reto) return null;
  return (
    <div ref={contenedor}>
      <CasillaReto
        key={estado.clave}
        reto={estado.reto}
        accion="sesion"
        alCambiar={estado.alCambiar}
        error={estado.esperando ? TEXTO_ESPERANDO_RETO : undefined}
      />
    </div>
  );
}

/**
 * Aviso del intento fallido. Si fue la contraseña, el foco va a ella (ya borrada) para reescribirla; si no,
 * el aviso toma el foco para que el lector de pantalla lo lea y en el celular quede a la vista.
 */
function AvisoEntrada({
  error,
  formulario,
}: {
  readonly error: ErrorSesion;
  readonly formulario: RefObject<HTMLFormElement | null>;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const contrasena = formulario.current?.elements.namedItem('contrasena');
    if (error.tipo === 'credenciales' && contrasena instanceof HTMLElement) contrasena.focus();
    else contenedor.current?.focus();
    contenedor.current?.scrollIntoView({ block: 'nearest' });
  }, [error, formulario]);
  const { titulo, detalle } = avisoEntrada(error);
  return (
    <div ref={contenedor} tabIndex={-1} className="scroll-mt-4 outline-none">
      <Aviso tono="peligro" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    </div>
  );
}
