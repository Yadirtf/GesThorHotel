import type { Resultado } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Campos, ErrorCompanias } from '../dominio/companias';
import { mensajeErrorCompanias } from './textos-companias';

const reintentable = (error: ErrorCompanias): boolean =>
  error.tipo === 'sin-conexion' || error.tipo === 'inesperado';

/** Los campos con error, si los hay. */
export const erroresDe = (resultado: Resultado<unknown, ErrorCompanias> | undefined): Campos =>
  resultado && !resultado.ok && resultado.error.tipo === 'datos' ? resultado.error.campos : {};

/** No se pudo traer lo que la pantalla muestra. */
export function CargaFallida({
  error,
  reintentar,
}: {
  readonly error: ErrorCompanias;
  readonly reintentar: () => void;
}) {
  const { titulo, detalle } = mensajeErrorCompanias(error);
  return (
    <Aviso tono={error.tipo === 'sin-permiso' ? 'info' : 'peligro'} titulo={titulo}>
      <p>{detalle}</p>
      {reintentable(error) || error.tipo === 'rechazado' ? (
        <Boton variante="secundario" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      ) : null}
    </Aviso>
  );
}

/** Por qué no se pudo hacer, enfocado y a la vista. Los errores de un campo se marcan en el campo. */
export function AvisoDeFallo({
  resultado,
  clave,
  conFormulario = false,
  accion,
}: {
  readonly resultado: Resultado<unknown, ErrorCompanias> | undefined;
  readonly clave: number;
  readonly conFormulario?: boolean;
  /** La salida para ese error, si la hay: ver la empresa repetida, cargar lo nuevo. */
  readonly accion?: (error: ErrorCompanias) => ReactNode;
}) {
  if (!resultado || resultado.ok || resultado.error.tipo === 'datos') return null;
  const { error } = resultado;
  const { titulo, detalle } = mensajeErrorCompanias(error);
  const salida = accion?.(error);
  return (
    <ZonaEnfocada key={clave}>
      <Aviso tono={error.tipo === 'sin-permiso' ? 'info' : 'peligro'} titulo={titulo}>
        <p>{detalle}</p>
        {conFormulario && reintentable(error) ? <p>Lo que escribiste sigue aquí.</p> : null}
        {salida ? <div className="mt-3">{salida}</div> : null}
      </Aviso>
    </ZonaEnfocada>
  );
}
