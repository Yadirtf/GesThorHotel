import { useCallback } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { ErrorSesion, PasoPendiente, Perfil } from '../dominio/sesion';
import { AvisoEntrada, enfocarPorNombre } from './aviso-entrada';
import { AvisoSesionTerminada } from './aviso-sesion-terminada';
import { useSesion } from './contexto-sesion';
import { avisoDeLaMisma } from './textos-sesion';
import { RetoEntrada } from './reto-entrada';
import { useFormularioEntrar } from './use-formulario-entrar';

export interface PropiedadesFormularioEntrar {
  readonly identificadorInicial: string;
  readonly alEntrar: (perfil: Perfil) => void;
  /** La cuenta debe dar el código (#62): la página pasa al paso siguiente. */
  readonly alPedirCodigo: (paso: PasoPendiente, identificador: string) => void;
  /** Ya se sabe quién es (entró con PIN): solo falta su contraseña, y sigue en el mismo hotel (#66). */
  readonly fijo?: { readonly empresaId: string };
}

/** Correo o usuario y contraseña. Pensado para el celular de recepción: dos campos y un botón. */
export function FormularioEntrar({
  identificadorInicial,
  alEntrar,
  alPedirCodigo,
  fijo,
}: PropiedadesFormularioEntrar) {
  const { sesion } = useSesion();
  const { formulario, enlazar, enviar, mutacion, reto } = useFormularioEntrar(
    identificadorInicial,
    alEntrar,
    alPedirCodigo,
    fijo?.empresaId,
  );
  const error = mutacion.data && !mutacion.data.ok ? mutacion.data.error : null;
  // Si fue la contraseña, el foco va a ella (ya borrada) para reescribirla.
  const enfocarCampo = useCallback(
    (e: ErrorSesion) =>
      e.tipo === 'credenciales' && enfocarPorNombre(formulario.current, 'contrasena'),
    [formulario],
  );

  return (
    <>
      {error ? (
        <AvisoEntrada
          key={mutacion.submittedAt}
          error={error}
          enfocarCampo={enfocarCampo}
          textos={fijo && avisoDeLaMisma(error)}
        />
      ) : (
        <AvisoSesionTerminada sesion={sesion} />
      )}
      <Tarjeta aria-label="Entrar">
        <form ref={formulario} noValidate onSubmit={enviar} className="space-y-5">
          <CampoIdentificador
            valorFijo={fijo ? identificadorInicial : null}
            enfocar={identificadorInicial === ''}
            enlace={enlazar('identificador')}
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
            {textoBoton(mutacion.isPending, reto.reto.esperando, fijo !== undefined)}
          </Boton>
        </form>
      </Tarjeta>
    </>
  );
}

function textoBoton(entrando: boolean, verificando: boolean, fijo: boolean): string {
  if (entrando) return 'Entrando…';
  if (verificando) return 'Verificando…';
  return fijo ? 'Continuar' : 'Entrar';
}

function CampoIdentificador({
  valorFijo,
  enfocar,
  enlace,
}: {
  readonly valorFijo: string | null;
  readonly enfocar: boolean;
  readonly enlace: ReturnType<ReturnType<typeof useFormularioEntrar>['enlazar']>;
}) {
  if (valorFijo !== null) {
    // Oculto, para que el gestor de contraseñas sepa de quién es la que llena.
    return (
      <input
        type="text"
        name="identificador"
        autoComplete="username"
        value={valorFijo}
        readOnly
        hidden
      />
    );
  }
  return (
    <Campo
      etiqueta="Correo o usuario"
      type="text"
      autoComplete="username"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      autoFocus={enfocar}
      aria-required
      {...enlace}
    />
  );
}
