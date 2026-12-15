import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';

import { useSesion } from './contexto-sesion';

export interface PropiedadesMenuCuenta {
  /** Enlace a la página para entrar, que pone la ruta (la presentación no conoce el enrutador). */
  readonly enlaceEntrar: ReactNode;
  /** Qué hacer después de salir (la ruta lleva a la página para entrar). */
  readonly alSalir?: () => void;
}

/** En el encabezado: quién tiene la sesión y «Salir», o el enlace para entrar. */
export function MenuCuenta({ enlaceEntrar, alSalir }: PropiedadesMenuCuenta) {
  const { sesion, salir } = useSesion();
  if (sesion.estado === 'comprobando') return null;
  if (sesion.estado === 'anonima') return enlaceEntrar;
  return (
    <div className="flex items-center gap-3">
      <span className="max-w-48 truncate text-texto-suave" title={sesion.perfil.correo}>
        {sesion.perfil.nombre}
      </span>
      <Boton
        variante="secundario"
        onClick={() => {
          void salir().then(alSalir);
        }}
      >
        Salir
      </Boton>
    </div>
  );
}
