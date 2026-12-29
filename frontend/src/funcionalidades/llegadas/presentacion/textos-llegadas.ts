import { diasEntre, type Fecha } from '@gesthor/dominio';

import { textoNoches, textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import type { NombreIcono } from '@/compartido/ui/iconos';
import type { TonoInsignia } from '@/compartido/ui/insignia-estado';
import type { TipoCalendario } from '@/funcionalidades/calendario';
import { quienEs } from '@/funcionalidades/reservas';

import type { Estadia, Lista, Llegada, Movimiento, Preparacion, Salida } from '../dominio/turno';

export const ASPECTO: Readonly<
  Record<
    Preparacion,
    { readonly texto: string; readonly tono: TonoInsignia; readonly icono: NombreIcono }
  >
> = {
  lista: { texto: 'Habitación lista', tono: 'exito', icono: 'check' },
  'por-confirmar': { texto: 'Confirma la salida', tono: 'advertencia', icono: 'reloj' },
  'por-limpiar': { texto: 'Por limpiar', tono: 'advertencia', icono: 'escoba' },
  'fuera-de-servicio': { texto: 'Fuera de servicio', tono: 'peligro', icono: 'prohibido' },
  retirada: { texto: 'Ya no se vende', tono: 'peligro', icono: 'prohibido' },
};

export const TITULOS: Readonly<Record<Lista, string>> = {
  llegan: 'Llegan',
  salen: 'Salen',
  ayer: 'Llegaban ayer',
};
export const SIN_NADIE: Readonly<Record<Lista, string>> = {
  llegan: 'Hoy no llega nadie.',
  salen: 'Hoy no sale nadie.',
  ayer: 'De ayer no falta nadie.',
};

/** «201 · Luz Marina Pérez». */
export const tituloDe = ({ habitacion, estadia }: Movimiento): string =>
  `${habitacion.numero} · ${quienEs(estadia)}`;

/** «Doble · Reserva 1042 · 2 personas», y si se le vendió otro tipo, cuál. */
export function datosDe(
  { habitacion, estadia }: Movimiento,
  tipos: readonly TipoCalendario[],
): readonly string[] {
  const nombre = (id: string) => tipos.find((t) => t.tipoId === id)?.nombre ?? 'Otro tipo';
  return [
    [
      nombre(habitacion.tipoId),
      // Sin datos del huésped ni grupo, su número ya es el título.
      ...(quienEs(estadia) === `Reserva ${estadia.numero}` ? [] : [`Reserva ${estadia.numero}`]),
      textoPersonas(estadia.personas),
    ].join(' · '),
    ...(estadia.tipoVendidoId
      ? [`Reservó ${nombre(estadia.tipoVendidoId)} y le asignaron ${nombre(habitacion.tipoId)}.`]
      : []),
  ];
}

export const textoHasta = (
  { entrada, salida }: Pick<Estadia, 'entrada' | 'salida'>,
  hoy: Fecha,
): string => `${textoNoches(diasEntre(entrada, salida))}, hasta el ${textoDiaSemana(salida, hoy)}`;

/** Lo que falta para recibir a los de hoy: «Faltan 4 por llegar: 2 por limpiar · 1 fuera de servicio». */
export function resumenDe(todas: readonly Llegada[]): string {
  const llegan = todas.filter(({ estadia }) => !estadia.alojado);
  if (llegan.length === 0) return todas.length === 1 ? 'Ya llegó.' : 'Ya llegaron todos.';
  const cuantos =
    llegan.length === todas.length
      ? ''
      : `${llegan.length === 1 ? 'Falta 1' : `Faltan ${llegan.length}`} por llegar. `;
  const cuantas = (cual: Preparacion) => llegan.filter((l) => l.preparacion === cual).length;
  const faltan = (
    [
      [cuantas('por-limpiar'), 'por limpiar'],
      [cuantas('por-confirmar'), 'con salida por confirmar'],
      [cuantas('fuera-de-servicio'), 'fuera de servicio'],
      [cuantas('retirada'), 'en habitación que ya no se vende'],
    ] as const
  ).filter(([n]) => n > 0);
  if (faltan.length > 0) {
    return `${cuantos}${faltan.map(([n, que]) => `${n} ${que}`).join(' · ')}`;
  }
  return `${cuantos}${llegan.length === 1 ? 'La habitación está lista.' : 'Todas las habitaciones están listas.'}`;
}

/** Cuántos faltan por salir, desde que sale el primero. */
export function resumenSalen(todas: readonly Salida[]): string | null {
  const faltan = todas.filter(({ estadia }) => !estadia.yaSalio).length;
  if (faltan === 0) return todas.length === 1 ? 'Ya salió.' : 'Ya salieron todos.';
  if (faltan === todas.length) return null;
  return faltan === 1 ? 'Falta 1 por salir.' : `Faltan ${faltan} por salir.`;
}

/** Si otro huésped sale hoy de ahí, qué revisar antes de limpiarla o entregarla. */
export function avisoDeSalida({ preparacion, saleOtro }: Llegada): readonly string[] {
  if (!saleOtro) return [];
  return preparacion === 'por-confirmar'
    ? [
        'Está marcada como limpia, pero falta el check-out del huésped anterior. Hazlo antes de entregarla.',
      ]
    : ['Falta el check-out del huésped que sale hoy de ahí.'];
}
