import { exito, fallo, type Fecha, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { type HabitacionPedida, MAXIMO_POR_GRUPO, type Responsable } from '../dominio/grupo';
import { nochesEscritas, vendiblesDesde } from '../dominio/noches';
import { SIN_HUESPED_NI_EMPRESA } from '../dominio/reserva';
import { esReintento, grupoCreado, type PedidoLeido } from './grupo-vendido';
import type { PrecioDeVenta, Venta } from './precio-de-venta';
import type { CambiosGrupos, GrupoPorVender, RepositorioGrupos } from './puertos/grupos';
import type { ReservaNueva } from './puertos/reservas';
import { NADIE } from './quien-responde';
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

/** Sin quién responda, el grupo se reconoce por su número. */
export type PedidoDeGrupo = PedidoDeHabitaciones & Responsable;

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
    const { responsableId, companiaId, ...resto } = pedido;
    return this.ejecutar(solicitante, resto, { responsableId, companiaId });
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
    responsable: Responsable | undefined,
  ): Promise<Resultado<void, ErrorReserva>> {
    const noches = nochesEscritas({ entrada, salida });
    if (!noches.ok) return noches;
    const pedido: PedidoLeido = { ...resto, ...noches.valor, responsable };
    const contexto = contextoDe(solicitante);
    // Como en una reserva suelta: se lee antes del turno y un rechazo espera a saber si es un reintento.
    const hoy = this.hoy();
    // Agregar también usa los datos de quien responde: si los retiró, no se le vende más a su nombre.
    const { responsableId: huespedId, companiaId } =
      responsable ?? (await this.grupos.leer(contexto, pedido.grupoId)) ?? NADIE;
    const sinEstanciaMinima = pedido.bloqueoId !== undefined;
    const aTiempo = vendiblesDesde(noches.valor, hoy);
    const vendible = aTiempo.ok
      ? await this.precio.comprobar(
          contexto,
          {
            ...pedido,
            noches: noches.valor,
            huespedId,
            companiaId,
            totalVisto,
            sinEstanciaMinima,
          },
          hoy,
        )
      : aTiempo;
    return this.grupos.cambiar(contexto, async (cambios) => {
      const grupo = await cambios.leer(pedido.grupoId);
      if (grupo === null && responsable === undefined) {
        return fallo(errorReserva('grupo.no_encontrado'));
      }
      const previas = await cambios.leerReservas(pedido.habitaciones.map((h) => h.reservaId));
      if (previas.length > 0 || (grupo !== null && responsable !== undefined)) {
        return esReintento(pedido, totalVisto, grupo, previas)
          ? exito(undefined)
          : fallo(
              errorReserva(
                grupo && responsable !== undefined ? 'grupo.id_en_uso' : 'reserva.id_en_uso',
              ),
            );
      }
      if (vendible.ok) return this.vender(cambios, pedido, grupo, vendible.valor);
      return grupo && vendible.error.codigo === 'reserva.compania_no_disponible'
        ? fallo(errorReserva('grupo.compania_archivada'))
        : vendible;
    });
  }

  private async vender(
    cambios: CambiosGrupos,
    pedido: PedidoLeido,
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
    const grupo =
      existente ??
      (await cambios.crearGrupo({ grupoId: pedido.grupoId, ...(pedido.responsable ?? NADIE) }));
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
