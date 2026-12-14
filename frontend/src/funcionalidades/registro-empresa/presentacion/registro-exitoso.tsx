import { useEffect, useRef } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { RegistroCreado } from '../dominio/error-registro';

/**
 * Confirmación del registro. Toma el foco para que el lector de pantalla la anuncie y para que en
 * el celular no quede la vista a mitad del formulario que ya no existe.
 */
export function RegistroExitoso({ registro }: { readonly registro: RegistroCreado }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus();
  }, []);
  return (
    <div className="space-y-6">
      <h1 ref={titulo} tabIndex={-1} className="text-3xl font-bold text-primario">
        ¡{registro.hotel} ya está en GesThorHotel!
      </h1>
      <Aviso tono="exito" titulo="Tu cuenta quedó creada">
        <p>
          Entra con <strong className="break-all">{registro.correo}</strong> y la contraseña que
          acabas de elegir. Como dueño, al entrar por primera vez te pediremos activar la
          verificación en dos pasos.
        </p>
      </Aviso>
    </div>
  );
}
