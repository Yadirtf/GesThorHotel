import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorHuespedes } from '../dominio/huespedes';
import { mensajeErrorHuespedes } from './textos-huespedes';
import type { useCompania } from './use-compania';

/** Por qué no quedó asociada o no se pudo quitar, y qué sí quedó guardado. */
export function AvisoCompania({
  accion: { data, submittedAt },
  elegida,
  recienAutorizo,
}: Pick<ReturnType<typeof useCompania>, 'accion' | 'elegida' | 'recienAutorizo'>) {
  if (!data || data.ok) return null;
  const { titulo, detalle } = textosDe(data.error, elegida !== null, recienAutorizo);
  return (
    <ZonaEnfocada key={submittedAt}>
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    </ZonaEnfocada>
  );
}

function textosDe(
  error: ErrorHuespedes,
  hayElegida: boolean,
  recienAutorizo: boolean,
): { titulo: string; detalle: string } {
  const texto = mensajeErrorHuespedes(error);
  if (error.tipo === 'cambio-otro') {
    return { ...texto, detalle: 'Revisa la empresa y elige otra vez si hace falta.' };
  }
  if (!hayElegida) return texto;
  if (recienAutorizo) {
    return {
      titulo: 'Guardamos su autorización, pero falta asociar la empresa',
      detalle: `${texto.titulo}. ${texto.detalle}`,
    };
  }
  return error.tipo === 'sin-conexion'
    ? { ...texto, detalle: 'La empresa que elegiste sigue aquí.' }
    : texto;
}
