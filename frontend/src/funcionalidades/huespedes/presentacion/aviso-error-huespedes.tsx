import type { Resultado } from '@gesthor/dominio';
import type { ReactNode, RefObject } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Campos, ErrorHuespedes } from '../dominio/huespedes';
import { mensajeErrorHuespedes } from './textos-huespedes';

/** Los campos con error, si los hay. */
export const erroresDe = (resultado: Resultado<unknown, ErrorHuespedes>): Campos =>
  !resultado.ok && resultado.error.tipo === 'datos' ? resultado.error.campos : {};

/** Tras enviar con varios datos por corregir, la lista de todos. Uno solo ya queda enfocado. */
export function ResumenDeEnvio({
  resultado,
  errores,
  formulario,
}: {
  readonly resultado: Resultado<unknown, ErrorHuespedes> | undefined;
  readonly errores: Campos;
  readonly formulario: RefObject<HTMLFormElement | null>;
}) {
  const mensajes = Object.values(errores);
  if (!resultado || resultado.ok || mensajes.length < 2) return null;
  return <ResumenErrores mensajes={mensajes} formulario={formulario} />;
}

/**
 * Por qué no se pudo, enfocado y a la vista. `clave` cambia en cada envío para que tome el foco otra vez. Los
 * errores de un campo no van aquí: se marcan en el campo.
 */
export function AvisoDeFallo({
  resultado,
  clave,
  conFormulario = false,
  enlaceFicha,
}: {
  readonly resultado: Resultado<unknown, ErrorHuespedes> | undefined;
  readonly clave: number;
  readonly conFormulario?: boolean;
  /** Si el documento ya es de alguien, el camino a su ficha. */
  readonly enlaceFicha?: (huespedId: string, texto: string) => ReactNode;
}) {
  if (!resultado || resultado.ok || resultado.error.tipo === 'datos') return null;
  const { error } = resultado;
  const { titulo, detalle } = mensajeErrorHuespedes(error);
  const reintentable = error.tipo === 'sin-conexion' || error.tipo === 'inesperado';
  const pideCuidado = !reintentable && error.tipo !== 'sin-permiso' && error.tipo !== 'rechazado';
  const deQuien = 'huespedId' in error ? error.huespedId : null;
  return (
    <ZonaEnfocada key={clave}>
      <Aviso tono={pideCuidado ? 'advertencia' : 'peligro'} titulo={titulo}>
        <p>{detalle}</p>
        {conFormulario && reintentable ? <p>Lo que escribiste sigue aquí.</p> : null}
        {deQuien && enlaceFicha ? (
          <div className="mt-3">{enlaceFicha(deQuien, 'Abrir su ficha')}</div>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}
