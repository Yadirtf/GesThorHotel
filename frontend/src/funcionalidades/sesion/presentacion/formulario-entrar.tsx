import { useCallback } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { ErrorSesion, PasoPendiente, Perfil } from '../dominio/sesion';
import { AvisoEntrada, enfocarPorNombre } from './aviso-entrada';
import { useSesion } from './contexto-sesion';
import { RetoEntrada } from './reto-entrada';
import { useFormularioEntrar } from './use-formulario-entrar';

export interface PropiedadesFormularioEntrar {
  readonly identificadorInicial: string;
  readonly alEntrar: (perfil: Perfil) => void;
  /** La cuenta debe dar el código (#62): la página pasa al paso siguiente. */
  readonly alPedirCodigo: (paso: PasoPendiente, identificador: string) => void;
}

/** Correo o usuario y contraseña. Pensado para el celular de recepción: dos campos y un botón. */
export function FormularioEntrar({
  identificadorInicial,
  alEntrar,
  alPedirCodigo,
}: PropiedadesFormularioEntrar) {
  const { sesion } = useSesion();
  const { formulario, enlazar, enviar, mutacion, reto } = useFormularioEntrar(
    identificadorInicial,
    alEntrar,
    alPedirCodigo,
  );
  const error = mutacion.data && !mutacion.data.ok ? mutacion.data.error : null;
  const terminada = sesion.estado === 'anonima' && sesion.terminada;
  // Si fue la contraseña, el foco va a ella (ya borrada) para reescribirla.
  const enfocarCampo = useCallback(
    (e: ErrorSesion) =>
      e.tipo === 'credenciales' && enfocarPorNombre(formulario.current, 'contrasena'),
    [formulario],
  );

  return (
    <>
      {error ? (
        <AvisoEntrada key={mutacion.submittedAt} error={error} enfocarCampo={enfocarCampo} />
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
    </>
  );
}
