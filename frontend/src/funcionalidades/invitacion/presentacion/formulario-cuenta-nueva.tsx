import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { useSesion } from '@/funcionalidades/sesion';
import { exito } from '@gesthor/dominio';

import type { VistaInvitacion } from '../dominio/invitacion';
import { useCasosInvitacion } from './contexto-invitacion';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { AvisoErrorInvitacion } from './aviso-error-invitacion';

export interface PropiedadesFormularioCuentaNueva {
  readonly token: string;
  readonly vista: VistaInvitacion;
  /** Ya creó su cuenta y entró. */
  readonly alEntrar: () => void;
  /** Creó su cuenta pero no se pudo entrar solo: que entre a mano con su usuario. */
  readonly alIrAEntrar: (usuario: string) => void;
}

/** Crea la cuenta y, si salió bien, entra con ella. Si no puede entrar sola, lleva a entrar con el usuario. */
function useCrearCuenta(
  token: string,
  usuario: string,
  datos: { readonly nombre: string; readonly contrasena: string },
  alEntrar: () => void,
  alIrAEntrar: (usuario: string) => void,
) {
  const casos = useCasosInvitacion();
  const { entrar } = useSesion();
  return useMutation({
    mutationFn: async () => {
      const creada = await casos.crearCuenta(token, usuario, datos.nombre, datos.contrasena);
      if (!creada.ok) return creada;
      const sesion = await entrar({ identificador: usuario, contrasena: datos.contrasena });
      // Si su rol pide el código del celular (#62), lo da en la pantalla de entrar.
      return exito(sesion.ok && sesion.valor.tipo === 'abierta');
    },
    onSuccess: (r) => {
      if (r.ok && r.valor) alEntrar();
      else if (r.ok) alIrAEntrar(usuario);
    },
  });
}

/** Para que el gestor de contraseñas guarde el usuario junto a la contraseña nueva. */
function UsuarioOculto({ usuario }: { readonly usuario: string }) {
  return (
    <input type="text" name="username" autoComplete="username" value={usuario} readOnly hidden />
  );
}

/**
 * Dos campos y un botón: su nombre (ya escrito por quien invitó) y la contraseña que elige. Al crearla entra
 * de una vez: pedirle que escriba de nuevo lo que acaba de escribir es fricción sin seguridad.
 */
export function FormularioCuentaNueva({
  token,
  vista,
  alEntrar,
  alIrAEntrar,
}: PropiedadesFormularioCuentaNueva) {
  const [nombre, setNombre] = useState(vista.nombre);
  const [contrasena, setContrasena] = useState('');
  const crear = useCrearCuenta(token, vista.usuario, { nombre, contrasena }, alEntrar, alIrAEntrar);
  const error = crear.data?.ok === false ? crear.data.error : null;
  const errorDe = (campo: 'nombre' | 'contrasena') =>
    error?.tipo === 'datos' && error.campo === campo ? error.mensaje : undefined;
  const formulario = useRef<HTMLFormElement>(null);
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    crear.mutate(undefined, {
      onSuccess: () => {
        enfocarPrimerError(formulario.current);
      },
    });
  };

  return (
    <form ref={formulario} noValidate onSubmit={enviar} className="space-y-5">
      <AvisoErrorInvitacion error={error} />
      <UsuarioOculto usuario={vista.usuario} />
      <Campo
        etiqueta="Tu nombre y apellido"
        autoComplete="name"
        autoCapitalize="words"
        maxLength={120}
        value={nombre}
        error={errorDe('nombre')}
        aria-required
        onChange={(evento) => {
          setNombre(evento.target.value);
          if (errorDe('nombre')) crear.reset();
        }}
      />
      <CampoContrasena
        etiqueta="Crea tu contraseña"
        autoComplete="new-password"
        ayuda="Al menos 10 caracteres. Una frase que recuerdes es lo más seguro."
        value={contrasena}
        error={errorDe('contrasena')}
        aria-required
        onChange={(evento) => {
          setContrasena(evento.target.value);
          if (errorDe('contrasena')) crear.reset();
        }}
      />
      <Boton type="submit" className="w-full" cargando={crear.isPending}>
        {crear.isPending ? 'Creando tu cuenta…' : 'Crear mi cuenta y entrar'}
      </Boton>
    </form>
  );
}
