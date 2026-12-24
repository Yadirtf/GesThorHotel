import { ETIQUETA_ROL } from '@/compartido/dominio/roles';

import type { Detalle } from './actividad';

/** «dejó a Luis Pérez como Recepción en Sede Centro». */
export function roles({ referencia, roles: dados }: Detalle): string {
  const a = `a ${referencia ?? 'alguien del equipo'}`;
  if (dados.length === 0) return `dejó ${a} sin sedes`;
  const lista = dados.map(
    ({ rol, sede: donde }) => `${ETIQUETA_ROL[rol]}${donde ? ` en ${donde}` : ''}`,
  );
  return `dejó ${a} como ${new Intl.ListFormat('es-CO').format(lista)}`;
}
