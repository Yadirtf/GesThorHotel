import type { EventoDominio } from '../../../compartido/dominio/evento-dominio';
import type { Cuenta } from '../dominio/folio';
import type { HabitacionQueSeDeja, MotivoDeReabrir } from '../dominio/salida';

/**
 * Para facturar (#107) basta saber cuál estadía: la cuenta se vuelve a leer entonces. Sin huésped, empresa ni valores: el
 * evento se queda aunque una persona retire su autorización.
 */
export function eventosDeSalida(
  { reservaId, numero }: Pick<Cuenta, 'reservaId' | 'numero'>,
  salidaId: string,
  { habitacionId, numero: habitacion, anterior }: HabitacionQueSeDeja,
  ocurridoEn: Date,
  /** Si se deshace. */
  motivo: MotivoDeReabrir | null = null,
): readonly EventoDominio<object>[] {
  const carga = { reservaId, numero, salidaId, habitacion };
  const salida = motivo
    ? { tipo: 'folios.salida-deshecha' as const, ocurridoEn, carga: { ...carga, motivo } }
    : { tipo: 'folios.estadia-cerrada' as const, ocurridoEn, carga };
  if (anterior === null) return [salida];
  return [
    salida,
    {
      ...{ tipo: 'habitaciones.estado-cambiado', ocurridoEn },
      carga: { habitacionId, numero: habitacion, anterior, nuevo: 'sucia' },
    },
  ];
}
