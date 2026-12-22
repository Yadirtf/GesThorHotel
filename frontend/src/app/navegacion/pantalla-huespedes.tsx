import { Link, useBlocker } from '@tanstack/react-router';
import { useState } from 'react';

import type { Permiso } from '@/compartido/dominio/roles';
import { Icono } from '@/compartido/ui/iconos';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { ConPermisoHuespedes } from '@/funcionalidades/huespedes';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { PantallaTrabajo, type PropiedadesPantallaTrabajo } from './pantalla-trabajo';

/** Marco de las pantallas de huéspedes: con sesión, sede y permiso para ver sus datos. */
export function PantallaHuespedes({
  children,
  permiso = 'huespedes.gestionar',
  ...marco
}: Omit<PropiedadesPantallaTrabajo, 'ancho'> & { readonly permiso?: Permiso }) {
  return (
    <PantallaTrabajo ancho="angosta" {...marco}>
      {(acceso) => (
        <ConPermisoHuespedes
          acceso={acceso}
          permiso={permiso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          {children(acceso)}
        </ConPermisoHuespedes>
      )}
    </PantallaTrabajo>
  );
}

/** «← Huéspedes», arriba del título. */
export function EnlaceHuespedes() {
  return (
    <Link to="/huespedes" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      Huéspedes
    </Link>
  );
}

export const enlaceFicha = (huespedId: string, texto: string) => (
  <Link to="/huespedes/$huespedId" params={{ huespedId }} className={clasesEnlaceSecundario}>
    {texto}
  </Link>
);

/** Solo el dueño puede ponerlo: a los demás se les dice que le avisen. */
export const enlaceContacto = ({ sede }: AccesoListo) =>
  sede.permisos.includes('huespedes.configurar') ? (
    <Link to="/huespedes/autorizacion" className={clasesEnlaceBoton}>
      Poner contacto
    </Link>
  ) : null;

/** Pregunta antes de perder lo escrito. Al guardar se sale con `ignoreBlocker`. */
export function useSalidaConAviso() {
  const [pendiente, setPendiente] = useState(false);
  useBlocker({
    shouldBlockFn: () => !window.confirm('Tienes cambios sin guardar. ¿Salir sin guardarlos?'),
    disabled: !pendiente,
    enableBeforeUnload: pendiente,
  });
  return setPendiente;
}
