import type { ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import { useSesion } from './contexto-sesion';
import { FormularioEntrar } from './formulario-entrar';

export interface PropiedadesConContrasena {
  /** false: la pantalla también se abre con PIN. */
  readonly exigir?: boolean;
  readonly children: ReactNode;
}

/**
 * Puerta de lo que no se hace con un PIN (#66): seis cifras no bastan para precios, huéspedes o el equipo. Pide solo la
 * contraseña y, al acertar, abre la misma pantalla. La API lo exige igual; aquí se evita el rechazo.
 */
export function ConContrasena({ exigir = true, children }: PropiedadesConContrasena) {
  const { sesion, salir } = useSesion();
  if (!exigir || sesion.estado !== 'activa' || !sesion.perfil.conPin) return children;
  const { nombre, correo, empresaId } = sesion.perfil;
  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <EncabezadoPagina
        antetitulo={nombre}
        titulo="Escribe tu contraseña para seguir"
        descripcion="Entraste con tu PIN. Esta parte pide la contraseña para cuidar los datos del hotel."
      />
      <FormularioEntrar
        identificadorInicial={correo}
        fijo={{ empresaId }}
        // La pantalla aparece sola: la sesión deja de ser de PIN.
        alEntrar={() => undefined}
        // Ahora su rol da código: eso se hace desde el principio, en la página para entrar.
        alPedirCodigo={() => void salir()}
      />
    </div>
  );
}
