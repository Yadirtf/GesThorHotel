import { useEffect, useRef } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { ErrorSesion } from '../dominio/sesion';
import { type ContextoCodigo, type TextoAviso, avisoEntrada } from './textos-sesion';

/**
 * Aviso de un intento fallido. Si `enfocarCampo` pone el foco en el campo a corregir (ya borrado), se deja
 * ahí; si no, el aviso toma el foco para que el lector de pantalla lo lea y en el celular quede a la vista.
 */
export function AvisoEntrada({
  error,
  enfocarCampo,
  contexto,
  textos,
}: {
  readonly error: ErrorSesion;
  readonly enfocarCampo: (error: ErrorSesion) => boolean;
  readonly contexto?: ContextoCodigo;
  /** Un texto más preciso que el general, si el paso lo tiene. */
  readonly textos?: TextoAviso | undefined;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Si el foco fue al campo, el navegador ya lo deja a la vista: subir al aviso lo escondería en el celular.
    if (enfocarCampo(error)) return;
    contenedor.current?.focus();
    contenedor.current?.scrollIntoView({ block: 'nearest' });
  }, [error, enfocarCampo]);
  const { titulo, detalle } = textos ?? avisoEntrada(error, contexto);
  return (
    <div ref={contenedor} tabIndex={-1} className="scroll-mt-4 outline-none">
      <Aviso tono="peligro" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    </div>
  );
}

/** Enfoca un campo del formulario por su nombre; dice si pudo. */
export function enfocarPorNombre(formulario: HTMLFormElement | null, nombre: string): boolean {
  const campo = formulario?.elements.namedItem(nombre);
  if (!(campo instanceof HTMLElement)) return false;
  campo.focus();
  return true;
}
