import { type Dinero, exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Noches } from '../dominio/noches';
import { sumar } from './precio-de-venta';
import type { RepositorioGrupos } from './puertos/grupos';
import type { NombresDeHuespedes } from './puertos/nombres';
import { vistaDeGrupo, type VistaGrupo } from './vista-grupo';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

const MAXIMO_EN_LISTA = 50;

export interface GrupoEnLista extends VistaGrupo, Noches {
  readonly habitaciones: number;
}

export interface GrupoCompleto extends VistaGrupo {
  readonly reservas: readonly VistaReserva[];
  /** De las que siguen en pie; con PIN, solo de las que se ven. */
  readonly total: Dinero;
}

/** Los grupos de la sede activa (#93). */
export class ConsultarGrupos {
  constructor(
    private readonly grupos: RepositorioGrupos,
    private readonly huespedes: NombresDeHuespedes,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  async vigentes(
    solicitante: Solicitante,
  ): Promise<{ readonly grupos: readonly GrupoEnLista[]; readonly hayMas: boolean }> {
    const contexto = contextoDe(solicitante);
    const hoy = this.hoy();
    const leidos = await this.grupos.vigentes(contexto, hoy, MAXIMO_EN_LISTA + 1);
    const pagina = leidos.slice(0, MAXIMO_EN_LISTA);
    const ids = new Set(pagina.flatMap(({ responsableId }) => responsableId ?? []));
    const huespedes = await this.huespedes.leer(contexto, [...ids]);
    return {
      grupos: pagina.map((grupo) => ({
        ...vistaDeGrupo(grupo, huespedes, { salida: grupo.salida, cancelada: false }, hoy),
        ...{ entrada: grupo.entrada, salida: grupo.salida, habitaciones: grupo.habitaciones },
      })),
      hayMas: leidos.length > MAXIMO_EN_LISTA,
    };
  }

  /** `soloEnPie` responde como si no existiera cuando ya terminó o se canceló todo. */
  async uno(
    solicitante: Solicitante,
    grupoId: string,
    soloEnPie: boolean,
  ): Promise<Resultado<GrupoCompleto, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const grupo = await this.grupos.leer(contexto, grupoId);
    const hoy = this.hoy();
    const enPie = (grupo?.reservas ?? []).filter((r) => r.cancelacion === null);
    const vigentes = enPie.filter((r) => r.salida >= hoy);
    if (!grupo || (soloEnPie && vigentes.length === 0)) {
      return fallo(errorReserva('grupo.no_encontrado'));
    }
    const { responsableId } = grupo;
    const [reservas, huespedes] = await Promise.all([
      this.nombrar.ejecutar(contexto, soloEnPie ? vigentes : grupo.reservas),
      this.huespedes.leer(contexto, responsableId === null ? [] : [responsableId]),
    ]);
    // Mientras alguna no termine, el nombre se usa para cumplirles.
    const estadia = { salida: hoy, cancelada: vigentes.length === 0 };
    return exito({
      ...vistaDeGrupo(grupo, huespedes, estadia, hoy),
      reservas,
      total: sumar(soloEnPie ? vigentes : enPie),
    });
  }

  private hoy() {
    return fechaEn(this.reloj.ahora(), ZONA_HOTEL);
  }
}
