import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import { useSesion } from './contexto-sesion';
import { FormularioEntrar } from './formulario-entrar';
import { AvisoSalida } from './menu-cuenta';
import { useSalida } from './use-salida';

export interface PropiedadesConContrasena {
  /** false: la pantalla también se abre con PIN. */
  readonly exigir?: boolean;
  /** Enlace para dejarlo y volver a lo que sí se abre con PIN; lo pone la ruta. */
  readonly volver: ReactNode;
  /** false: hay algo sin terminar que se perdería al cambiar de sesión, y prefiere quedarse. */
  readonly confirmar?: () => boolean;
  readonly children: ReactNode;
}

/**
 * Puerta de lo que no se hace con un PIN (#66): seis cifras no bastan para precios, huéspedes o el equipo. Pide solo la
 * contraseña y, al acertar, abre la misma pantalla. La API lo exige igual; aquí se evita el rechazo.
 */
export function ConContrasena({
  exigir = true,
  volver,
  confirmar,
  children,
}: PropiedadesConContrasena) {
  const { sesion } = useSesion();
  const [daCodigo, setDaCodigo] = useState(false);
  if (!exigir || sesion.estado !== 'activa' || !sesion.perfil.conPin) return children;
  const { nombre, correo, empresaId } = sesion.perfil;
  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <EncabezadoPagina
        antetitulo={nombre}
        titulo="Escribe tu contraseña para seguir"
        descripcion="Entraste con tu PIN. Esta parte pide la contraseña para cuidar los datos del hotel."
      />
      {daCodigo ? (
        <AhoraConCodigo />
      ) : (
        <FormularioEntrar
          identificadorInicial={correo}
          fijo={{ empresaId, ...(confirmar ? { confirmar } : {}) }}
          // La pantalla aparece sola: la sesión deja de ser de PIN.
          alEntrar={() => undefined}
          alPedirCodigo={() => {
            setDaCodigo(true);
          }}
        />
      )}
      <div className="flex justify-center">{volver}</div>
    </div>
  );
}

/** Su rol cambió desde que creó el PIN: el código se da en la página para entrar, desde el principio. */
function AhoraConCodigo() {
  // Al cerrar la sesión, la ruta lleva sola a la página para entrar.
  const salida = useSalida({});
  return (
    <>
      <Aviso tono="advertencia" titulo="Ahora tu cuenta entra con un código de tu celular">
        <p>Tu contraseña está bien. Entra de nuevo con ella y te pediremos el código.</p>
        <Boton className="mt-3" cargando={salida.saliendo} onClick={salida.alTocar}>
          Entrar de nuevo
        </Boton>
      </Aviso>
      <AvisoSalida salida={salida} boton="Entrar de nuevo" />
    </>
  );
}
