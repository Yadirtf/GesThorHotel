import { useEffect, useRef, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';

export interface PropiedadesRegistroExitoso {
  readonly registro: { readonly hotel: string; readonly correo: string };
  /** El siguiente paso (entrar), que pone la ruta. */
  readonly children?: ReactNode;
}

/**
 * Confirmación del registro. Toma el foco para que el lector de pantalla la anuncie y para que en
 * el celular no quede la vista a mitad del formulario que ya no existe.
 */
export function RegistroExitoso({ registro, children }: PropiedadesRegistroExitoso) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus();
  }, []);
  return (
    <Tarjeta className="animate-aparecer space-y-6 text-center">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-exito-fondo text-exito-texto">
        <Icono nombre="check" className="size-8" />
      </span>
      <h1
        ref={titulo}
        tabIndex={-1}
        className="font-titulo text-titulo font-semibold text-balance text-texto"
      >
        ¡{registro.hotel} ya está en GesThorHotel!
      </h1>
      <Aviso tono="exito" titulo="Tu cuenta quedó creada" className="text-left">
        <p>
          Entrarás con <strong className="break-all">{registro.correo}</strong> y la contraseña que
          acabas de elegir. Como dueño, la primera vez te pediremos activar la verificación en dos
          pasos.
        </p>
      </Aviso>
      {children ? <div className="flex justify-center">{children}</div> : null}
    </Tarjeta>
  );
}
