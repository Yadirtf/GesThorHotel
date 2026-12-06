import type { TonoInsignia } from '@/compartido/ui/insignia-estado';

import type { EstadoDependencia, NivelServicio } from '../dominio/estado-servicio';

interface Presentacion {
  readonly tono: TonoInsignia;
  readonly texto: string;
}

export const presentacionNivel: Record<NivelServicio, Presentacion> = {
  operativo: { tono: 'exito', texto: 'Operativo' },
  degradado: { tono: 'advertencia', texto: 'Degradado' },
};

export const presentacionDependencia: Record<EstadoDependencia, Presentacion> = {
  ok: { tono: 'exito', texto: 'En línea' },
  caido: { tono: 'peligro', texto: 'Caído' },
  'no-configurado': { tono: 'neutro', texto: 'No configurado' },
};

const formatoFecha = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

export function formatearFechaConsulta(fecha: Date): string {
  return formatoFecha.format(fecha);
}
