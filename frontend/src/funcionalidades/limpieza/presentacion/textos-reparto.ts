import type { NombreIcono } from '@/compartido/ui/iconos';

import type { ErrorReparto, Tarea } from '../dominio/reparto';

export const textoHabitaciones = (n: number): string =>
  n === 1 ? '1 habitación' : `${n} habitaciones`;

const personas = (n: number): string => (n === 1 ? '1 persona' : `${n} personas`);

/** «13 por limpiar entre 3 personas, 2 sin asignar». Lo ya limpio no cuenta. */
export function textoResumen(asignadas: number, entre: number, sinNadie: number): string {
  if (asignadas === 0) {
    return sinNadie === 0 ? 'Todas están limpias' : `${textoHabitaciones(sinNadie)} sin asignar`;
  }
  const reparto = `${asignadas} por limpiar ${entre === 1 ? 'para' : 'entre'} ${personas(entre)}`;
  return sinNadie === 0 ? reparto : `${reparto}, ${sinNadie} sin asignar`;
}

const FALLO: Readonly<Record<ErrorReparto['tipo'], readonly [titulo: string, detalle: string]>> = {
  'sin-conexion': ['No se guardó el reparto', 'Revisa tu internet y vuelve a intentarlo.'],
  inesperado: ['No se guardó el reparto', 'Algo salió mal de nuestro lado. Inténtalo de nuevo.'],
  'sin-permiso': ['No tienes permiso para repartir', 'Pídeselo a quien administra tu hotel.'],
  'otro-dia': ['Este reparto es de ayer', 'Toca el botón para repartir las de hoy.'],
  'repartio-otro': [
    'Otra persona repartió mientras tanto',
    'Toca el botón para ver cómo quedó. Lo que moviste aquí no se guardó.',
  ],
  'no-disponible': [
    'Una persona o una habitación ya no está disponible',
    'Toca el botón para repartir con lo que hay ahora.',
  ],
};
export const textoFallo = ({ tipo }: ErrorReparto) => FALLO[tipo];
/** Repetir lo mismo no sirve: hay que partir de lo que hay ahora. */
export const seReabre = ({ tipo }: ErrorReparto): boolean =>
  tipo === 'otro-dia' || tipo === 'repartio-otro' || tipo === 'no-disponible';

const SITUACION: Readonly<Record<NonNullable<Tarea['situacion']>, string>> = {
  sale: 'Sale hoy',
  sigue: 'Sigue ocupada',
};
/** Si quien durmió ahí ya se fue, se queda o sale hoy; null si nadie. */
export function textoSituacion({
  situacion,
  yaSalio,
}: Pick<Tarea, 'situacion' | 'yaSalio'>): string | null {
  if (yaSalio) return 'Ya salió: se puede entrar';
  return situacion && SITUACION[situacion];
}

/** Acompaña a `textoSituacion`. No es el reloj: ese ya dice «Por enviar». */
export const iconoSituacion = ({
  situacion,
  yaSalio,
}: Pick<Tarea, 'situacion' | 'yaSalio'>): NombreIcono =>
  yaSalio ? 'llave' : situacion === 'sale' ? 'salir' : 'usuario';

export const textoRecienPropuestas = (n: number): string =>
  n === 1
    ? 'Una habitación no la tenía nadie: ya va en la propuesta.'
    : `${n} habitaciones no las tenía nadie: ya van en la propuesta.`;
