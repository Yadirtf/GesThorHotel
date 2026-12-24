import { exito, fallo, type Fecha, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { type Grupo, type HabitacionPedida, MAXIMO_POR_GRUPO } from '../dominio/grupo';
import { type Noches, nochesEscritas, vendiblesDesde } from '../dominio/noches';
import { mismaReserva, type Reserva, SIN_HUESPED_NI_EMPRESA } from '../dominio/reserva';
import { type PrecioDeVenta, sumar, type Venta } from './precio-de-venta';
import type { CambiosGrupos, GrupoPorVender, RepositorioGrupos } from './puertos/grupos';
import type { ReservaNueva } from './puertos/reservas';
import { reservaCreada } from './reserva-creada';
import { tomarHabitaciones } from './tomar-habitaciones';

export interface PedidoDeHabitaciones {
  readonly grupoId: string;
  readonly entrada: string;
  readonly salida: string;
  /** Uno para todas; null: tarifa normal. */
  readonly planId: string | null;
  readonly habitaciones: readonly HabitacionPedida[];
  /** La suma que se le dijo a quien llama. */
  readonly totalVisto: string;
}

export interface PedidoDeAgregar extends PedidoDeHabitaciones {
  /** Se confirman de lo que ya tenía apartado; sin él, salen de lo libre. */
  readonly bloqueoId?: string | undefined;
}

export interface PedidoDeGrupo extends PedidoDeHabitaciones {
  /** null: no autorizó el uso de sus datos. El grupo se reconoce por su número. */
  readonly responsableId: string | null;
}

/** Lo pedido con las noches ya leídas. */
interface Pedido
  extends Noches, Pick<PedidoDeAgregar, 'grupoId' | 'planId' | 'habitaciones' | 'bloqueoId'> {
  /** undefined: se agregan a uno que ya existe, con su responsable. */
  readonly responsableId: string | null | undefined;
}

/**
 * Vende varias habitaciones de una vez, todas o ninguna (#93, ADR-0027). Cada una es una reserva normal, con su
 * precio, su cuenta y su cancelación; las reservas quedan sin huésped: el responsable no se hospeda en todas.
 */
export class VenderGrupo {
  constructor(
    private readonly grupos: RepositorioGrupos,
    private readonly precio: PrecioDeVenta,
    private readonly reloj: Reloj,
  ) {}

  crear(solicitante: Solicitante, pedido: PedidoDeGrupo): Promise<Resultado<void, ErrorReserva>> {
    return this.ejecutar(solicitante, pedido, pedido.responsableId);
  }

  agregar(
    solicitante: Solicitante,
    pedido: PedidoDeAgregar,
  ): Promise<Resultado<void, ErrorReserva>> {
    return this.ejecutar(solicitante, pedido, undefined);
  }

  private hoy(): Fecha {
    return fechaEn(this.reloj.ahora(), ZONA_HOTEL);
  }

  private async ejecutar(
    solicitante: Solicitante,
    { entrada, salida, totalVisto, ...resto }: PedidoDeAgregar,
    responsableId: string | null | undefined,
  ): Promise<Resultado<void, ErrorReserva>> {
    const noches = nochesEscritas({ entrada, salida });
    if (!noches.ok) return noches;
    const pedido: Pedido = { ...resto, ...noches.valor, responsableId };
    const contexto = contextoDe(solicitante);
    // Como en una reserva suelta: se lee antes del turno y un rechazo espera a saber si es un reintento.
    const hoy = this.hoy();
    // Agregar también usa los datos de quien responde: si los retiró, no se le vende más a su nombre.
    const huespedId =
      responsableId === undefined
        ? ((await this.grupos.leer(contexto, pedido.grupoId))?.responsableId ?? null)
        : responsableId;
    const sinEstanciaMinima = pedido.bloqueoId !== undefined;
    const aTiempo = vendiblesDesde(noches.valor, hoy);
    const vendible = aTiempo.ok
      ? await this.precio.comprobar(
          contexto,
          {
            ...pedido,
            noches: noches.valor,
            huespedId,
            companiaId: null,
            totalVisto,
            sinEstanciaMinima,
          },
          hoy,
        )
      : aTiempo;
    return this.grupos.cambiar(contexto, async (cambios) => {
      const grupo = await cambios.leer(pedido.grupoId);
      if (grupo === null && responsableId === undefined) {
        return fallo(errorReserva('grupo.no_encontrado'));
      }
      const previas = await cambios.leerReservas(pedido.habitaciones.map((h) => h.reservaId));
      if (previas.length > 0 || (grupo !== null && responsableId !== undefined)) {
        return esReintento(pedido, totalVisto, grupo, previas)
          ? exito(undefined)
          : fallo(
              errorReserva(
                grupo && responsableId !== undefined ? 'grupo.id_en_uso' : 'reserva.id_en_uso',
              ),
            );
      }
      return vendible.ok ? this.vender(cambios, pedido, grupo, vendible.valor) : vendible;
    });
  }

  private async vender(
    cambios: CambiosGrupos,
    pedido: Pedido,
    existente: GrupoPorVender | null,
    { precios, tipos, plan, hoy }: Venta,
  ): Promise<Resultado<void, ErrorReserva>> {
    const { habitaciones, entrada, salida, planId } = pedido;
    if ((existente?.enPie ?? 0) + habitaciones.length > MAXIMO_POR_GRUPO) {
      return fallo(errorReserva('grupo.tope_alcanzado'));
    }
    if (!(await cambios.retenerSede())) return fallo(errorReserva('reserva.sede_inactiva'));
    // Con el turno ya tomado: mientras se esperaba, lo apartado pudo vencer.
    const lugares = await tomarHabitaciones(cambios, pedido, tipos, this.hoy());
    if (!lugares.ok) return lugares;
    const grupo = existente ?? (await cambios.crearGrupo(pedidoNuevo(pedido)));
    const nuevas = habitaciones.map((h, i): ReservaNueva => {
      const habitacionId = lugares.valor.get(h.reservaId);
      const precio = precios[i];
      if (!habitacionId || !precio)
        throw new Error('Falta la habitación o el precio de una reserva');
      return {
        ...{ ...h, entrada, salida, planId, habitacionId, noches: precio.noches },
        ...SIN_HUESPED_NI_EMPRESA,
        noReembolsableDesde: plan?.noReembolsable ? hoy : null,
      };
    });
    const creadas = await cambios.crear(nuevas, grupo.grupoId);
    const ocurridoEn = this.reloj.ahora();
    await cambios.registrar([
      ...(existente ? [] : [grupoCreado(grupo, pedido, precios, ocurridoEn)]),
      ...nuevas.map((nueva) =>
        reservaCreada(nueva, creadas, ocurridoEn, {
          grupoId: grupo.grupoId,
          ...(pedido.bloqueoId === undefined ? {} : { bloqueoId: pedido.bloqueoId }),
        }),
      ),
    ]);
    return exito(undefined);
  }
}

const pedidoNuevo = ({ grupoId, responsableId = null }: Pedido) => ({ grupoId, responsableId });

const grupoCreado = (
  { grupoId, numero, responsableId }: Grupo,
  { habitaciones, entrada, salida }: Pedido,
  precios: Venta['precios'],
  ocurridoEn: Date,
) => ({
  tipo: 'reservas.grupo-creado' as const,
  ocurridoEn,
  carga: {
    ...{ grupoId, numero, responsableId, entrada, salida },
    ...{ habitaciones: habitaciones.length, total: sumar(precios) },
  },
});

/** El mismo envío otra vez: las mismas habitaciones, en el mismo grupo y con el mismo total. */
function esReintento(
  { habitaciones, responsableId, planId, entrada, salida }: Pedido,
  totalVisto: string,
  grupo: GrupoPorVender | null,
  previas: readonly Reserva[],
): boolean {
  if (grupo === null || previas.length !== habitaciones.length) return false;
  if (responsableId !== undefined && responsableId !== grupo.responsableId) return false;
  return (
    sumar(previas).aTexto() === totalVisto &&
    habitaciones.every(({ reservaId, tipoId, personas }) => {
      const previa = previas.find((r) => r.reservaId === reservaId);
      const pedida = { tipoId, personas, planId, entrada, salida, ...SIN_HUESPED_NI_EMPRESA };
      return (
        previa?.grupo?.grupoId === grupo.grupoId &&
        mismaReserva(previa, pedida, previa.total.aTexto())
      );
    })
  );
}
