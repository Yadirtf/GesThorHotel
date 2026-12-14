import { useEffect, useRef } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { ErrorRegistro } from '../dominio/error-registro';
import { avisoServicio } from './textos-registro';

export type ErrorDeServicio = Exclude<ErrorRegistro, { tipo: 'campos' }>;

/**
 * Aviso cuando el problema no es de un campo (sin conexión, registro cerrado…). Toma el foco y se
 * desplaza a la vista: en el celular el botón de enviar queda lejos de él y parecería que no pasó nada.
 */
export function AvisoServicio({ error }: { readonly error: ErrorDeServicio }) {
  const contenedor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    contenedor.current?.focus();
    contenedor.current?.scrollIntoView({ block: 'start' });
  }, []);
  const { titulo, detalle } = avisoServicio[error.tipo];
  return (
    <div ref={contenedor} tabIndex={-1} className="scroll-mt-4 outline-none">
      <Aviso tono="peligro" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    </div>
  );
}
