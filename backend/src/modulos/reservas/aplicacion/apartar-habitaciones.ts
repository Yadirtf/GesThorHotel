import { exito, fallo, type Fecha, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import {
  type BloqueoConHabitaciones,
  apartables,
  leerPlazo,
  MAXIMO_BLOQUEOS_POR_GRUPO,
  MAXIMO_BLOQUEOS_POR_SEDE,
  type TipoApartado,
} from '../dominio/bloqueo';
import type { TipoConHabitaciones } from '../dominio/disponibilidad';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorEstanciaMinima, errorReserva } from '../dominio/errores-reserva';
import { minimaIncumplida } from '../dominio/estancia-minima';
import type { Grupo } from '../dominio/grupo';
import { type Noches, nochesEscritas, vendiblesDesde } from '../dominio/noches';
import { repartirHabitaciones } from '../dominio/repartir-habitaciones';
import type { CambiosBloqueos, RepositorioBloqueos } from './puertos/bloqueos';
import type { RepositorioEstadias } from './puertos/estadias';
import type { RepositorioGrupos } from './puertos/grupos';
import type { NombresDeHuespedes } from './puertos/nombres';
import type { PreciosDeEstadia } from './puertos/precios-de-estadia';

export interface PedidoDeApartar {
  readonly bloqueoId: string;
  readonly grupoId: string;
  /** undefined: para un grupo que ya existe. null: grupo nuevo cuyo responsable no autorizó sus datos. */
  readonly responsableId: string | null | undefined;
  readonly entrada: string;
  readonly salida: string;
  readonly hasta: string;
  readonly habitaciones: readonly TipoApartado[];
}

interface Pedido extends Omit<PedidoDeApartar, 'entrada' | 'salida'> {
  readonly noches: Noches;
}

/** Aparta habitaciones para un grupo hasta una fecha, todas o ninguna, sin venderlas ni fijarles precio (#93, ADR-0027). */
export class ApartarHabitaciones {
  constructor(
    private readonly bloqueos: RepositorioBloqueos,
    private readonly grupos: RepositorioGrupos,
    private readonly estadias: RepositorioEstadias,
    private readonly precios: PreciosDeEstadia,
    private readonly huespedes: NombresDeHuespedes,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { entrada, salida, ...resto }: PedidoDeApartar,
  ): Promise<Resultado<void, ErrorReserva>> {
    const escritas = nochesEscritas({ entrada, salida });
    if (!escritas.ok) return escritas;
    const cortas = apartables(escritas.valor);
    if (!cortas.ok) return cortas;
    const pedido: Pedido = { ...resto, noches: cortas.valor };
    const contexto = contextoDe(solicitante);
    // Se lee antes del turno y un rechazo espera a saber si es un reintento.
    const apartable = await this.comprobar(contexto, pedido);
    return this.bloqueos.cambiar(contexto, async (cambios) => {
      const [previo, grupo] = [
        await cambios.leerBloqueo(pedido.bloqueoId),
        await cambios.leer(pedido.grupoId),
      ];
      if (previo) {
        return esReintento(pedido, previo, grupo)
          ? exito(undefined)
          : fallo(errorReserva('bloqueo.id_en_uso'));
      }
      if (!grupo && pedido.responsableId === undefined) {
        return fallo(errorReserva('grupo.no_encontrado'));
      }
      if (grupo && pedido.responsableId !== undefined) {
        return fallo(errorReserva('grupo.id_en_uso'));
      }
      return apartable.ok ? this.apartar(cambios, pedido, grupo, apartable.valor) : apartable;
    });
  }

  private async comprobar(
    contexto: ContextoEmpresa,
    { grupoId, responsableId, noches, habitaciones }: Pedido,
  ): Promise<Resultado<readonly TipoConHabitaciones[], ErrorReserva>> {
    const hoy = this.hoy();
    const aTiempo = vendiblesDesde(noches, hoy);
    if (!aTiempo.ok) return aTiempo;
    // Apartar para un grupo también usa los datos de quien responde: si los retiró, no se hace a su nombre.
    const [huespedId, { tipos }] = await Promise.all([
      responsableId === undefined
        ? this.grupos.leer(contexto, grupoId).then((g) => g?.responsableId ?? null)
        : responsableId,
      this.estadias.leer(contexto, noches, hoy),
    ]);
    const pedidos = habitaciones.flatMap(({ tipoId }) => {
      const tipo = tipos.find((t) => t.tipoId === tipoId);
      return tipo ? [{ ...noches, tipoId, personas: 1, capacidad: tipo.capacidad }] : [];
    });
    // Lo mismo si el tipo es de otra sede o no existe: la respuesta no dice cuál.
    if (pedidos.length < habitaciones.length) {
      return fallo(errorDisponibilidad('disponibilidad.agotada'));
    }
    const [{ minimos }, huespedes] = await Promise.all([
      this.precios.cotizar(contexto, pedidos, { companiaId: null }),
      this.huespedes.leer(contexto, huespedId === null ? [] : [huespedId]),
    ]);
    const minima = minimaIncumplida(noches, hoy, minimos);
    if (minima !== null) return fallo(errorEstanciaMinima(minima));
    if (huespedId !== null && huespedes.get(huespedId)?.autoriza !== true) {
      return fallo(errorReserva('reserva.huesped_no_disponible'));
    }
    return exito(tipos);
  }

  private async apartar(
    cambios: CambiosBloqueos,
    { bloqueoId, grupoId, responsableId = null, noches, hasta: escrita, habitaciones }: Pedido,
    existente: Grupo | null,
    tipos: readonly TipoConHabitaciones[],
  ): Promise<Resultado<void, ErrorReserva>> {
    // Con el turno tomado: pudo esperar pasada la medianoche.
    const hoy = this.hoy();
    const plazo = leerPlazo(escrita, noches, hoy);
    if (!plazo.ok) return plazo;
    const vivos = await cambios.contarVivos(grupoId, hoy);
    if (vivos.enGrupo >= MAXIMO_BLOQUEOS_POR_GRUPO) {
      return fallo(errorReserva('bloqueo.tope_del_grupo'));
    }
    if (vivos.enSede >= MAXIMO_BLOQUEOS_POR_SEDE) {
      return fallo(errorReserva('bloqueo.tope_de_la_sede'));
    }
    if (!(await cambios.retenerSede())) return fallo(errorReserva('reserva.sede_inactiva'));
    const activas = await cambios.retenerActivas(habitaciones.map((h) => h.tipoId));
    const ocupadas = await cambios.ocupadas(noches, hoy);
    const alFinal = await cambios.fueraDeServicio();
    const pedidas = habitaciones.flatMap(({ tipoId, cuantas }) =>
      Array.from({ length: cuantas }, (_, i) => ({ reservaId: `${tipoId}:${i}`, tipoId })),
    );
    const existencias = { activas, ocupadas, alFinal };
    const lugares = repartirHabitaciones(pedidas, existencias, tipos, 'apartó');
    if (!lugares.ok) return lugares;
    const grupo = existente ?? (await cambios.crearGrupo({ grupoId, responsableId }));
    const bloqueo = { bloqueoId, grupoId, ...noches, hasta: plazo.valor };
    const apartadas = pedidas.flatMap(({ reservaId, tipoId }) => {
      const habitacionId = lugares.valor.get(reservaId);
      return habitacionId ? [{ habitacionId, tipoId }] : [];
    });
    await cambios.crear(bloqueo, apartadas);
    const ocurridoEn = this.reloj.ahora();
    await cambios.registrar([
      {
        tipo: 'reservas.habitaciones-apartadas',
        ocurridoEn,
        carga: {
          ...{ ...bloqueo, numero: grupo.numero, responsableId: grupo.responsableId },
          habitaciones: apartadas.length,
        },
      },
    ]);
    return exito(undefined);
  }

  private hoy(): Fecha {
    return fechaEn(this.reloj.ahora(), ZONA_HOTEL);
  }
}

/** El mismo envío otra vez, aunque después lo hayan prorrogado o liberado. */
function esReintento(
  { grupoId, responsableId, noches, habitaciones }: Pedido,
  previo: BloqueoConHabitaciones,
  grupo: Grupo | null,
): boolean {
  if (previo.grupoId !== grupoId) return false;
  if (responsableId !== undefined && responsableId !== grupo?.responsableId) return false;
  const total = habitaciones.reduce((t, { cuantas }) => t + cuantas, 0);
  return (
    previo.entrada === noches.entrada &&
    previo.salida === noches.salida &&
    previo.habitaciones.length === total &&
    habitaciones.every(
      ({ tipoId, cuantas }) =>
        previo.habitaciones.filter((h) => h.tipoId === tipoId).length === cuantas,
    )
  );
}
