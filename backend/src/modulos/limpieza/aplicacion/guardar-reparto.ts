import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorLimpieza, errorLimpieza } from '../dominio/errores-limpieza';
import { type CambioDeReparto, type HabitacionPorRepartir, repartir } from '../dominio/reparto';
import type { PersonalDeLimpieza } from './puertos/personal';
import type { RepositorioReparto } from './puertos/reparto';

export interface PedidoDeReparto {
  /** El día que se veía al repartir: pasada la medianoche ya es otro. */
  readonly fecha: string;
  readonly cambios: readonly CambioDeReparto[];
}

const ids = (habitaciones: readonly HabitacionPorRepartir[]) =>
  habitaciones.map((h) => h.habitacionId);
const numeros = (habitaciones: readonly HabitacionPorRepartir[]) =>
  habitaciones.map((h) => h.numero);

/** Dice quién limpia cada habitación hoy (#89), todas a la vez o ninguna. */
export class GuardarReparto {
  constructor(
    private readonly reparto: RepositorioReparto,
    private readonly personal: PersonalDeLimpieza,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { fecha, cambios }: PedidoDeReparto,
  ): Promise<Resultado<void, ErrorLimpieza>> {
    const ahora = this.reloj.ahora();
    const hoy = fechaEn(ahora, ZONA_HOTEL);
    if (fecha !== hoy) return fallo(errorLimpieza('limpieza.otro_dia'));
    const contexto = contextoDe(solicitante);
    // Antes de abrir la transacción: no pide otra conexión con el turno tomado.
    const personas = await this.personal.asignables(contexto);
    const asignables = new Set(personas.map((p) => p.miembroId));
    const pedidas = cambios.map((c) => c.habitacionId);
    return this.reparto.cambiar(contexto, hoy, pedidas, async (c, dia) => {
      const { habitaciones, asignaciones } = dia;
      // La que se limpió después de que se fueran ya no tiene a nadie: no se ensucia otra vez.
      const ocupadas = new Set(
        [...dia.ocupacion].flatMap(([id, { yaSalio }]) => (yaSalio ? [] : [id])),
      );
      const lotes = repartir(cambios, { hoy, habitaciones, asignaciones, ocupadas, asignables });
      if (!lotes.ok) return lotes;
      if (lotes.valor.length === 0) return exito(undefined);
      await c.asignar(
        lotes.valor.flatMap(({ miembroId, habitaciones: suyas }) =>
          ids(suyas).map((habitacionId) => ({ habitacionId, miembroId })),
        ),
      );
      await c.marcar(ids(lotes.valor.flatMap((lote) => lote.ensuciadas)), 'sucia');
      await c.registrar(
        lotes.valor.map((lote) => ({
          tipo: 'limpieza.habitaciones-asignadas',
          ocurridoEn: ahora,
          carga: {
            fecha: hoy,
            miembroId: lote.miembroId,
            numeros: numeros(lote.habitaciones),
            ensuciadas: numeros(lote.ensuciadas),
          },
        })),
      );
      return exito(undefined);
    });
  }
}
