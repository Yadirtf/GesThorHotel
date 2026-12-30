import { exito, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import {
  esTipoEvento,
  type GrupoEvento,
  tiposDeGrupo,
} from '../../../compartido/dominio/tipos-evento';
import { describirEvento, idsDe } from '../dominio/describir-evento';
import { esDeSoporte } from '../dominio/describir-soporte';
import { type Hecho, type Movimiento, type Nombres, SIN_DETALLE } from '../dominio/movimiento';
import { type ErrorPeriodo, leerPeriodo } from '../dominio/periodo';
import type {
  NombresDeCompanias,
  NombresDeEmpresa,
  NombresDeInventario,
} from './puertos/nombres-del-hotel';
import type { Posicion, RegistroActividad } from './puertos/registro-actividad';

export const POR_PAGINA = 50;

export interface PeticionActividad {
  readonly desde: string;
  readonly hasta: string;
  readonly miembroId: string | null;
  readonly grupo: GrupoEvento | null;
  readonly despuesDe: Posicion | null;
}
export interface PaginaActividad {
  readonly movimientos: readonly Movimiento[];
  /** null: no hay más. */
  readonly siguiente: Posicion | null;
}

/**
 * El registro de actividad de la empresa (#67): quién hizo qué, cuándo y desde dónde. Los nombres son los de hoy: el
 * registro guarda ids, no una copia de los datos de las personas.
 */
export class ConsultarActividad {
  constructor(
    private readonly registro: RegistroActividad,
    private readonly empresa: NombresDeEmpresa,
    private readonly inventario: NombresDeInventario,
    private readonly companias: NombresDeCompanias,
    private readonly modulo: Nombres['modulo'],
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { miembroId, grupo, despuesDe, ...dias }: PeticionActividad,
  ): Promise<Resultado<PaginaActividad, ErrorPeriodo>> {
    const periodo = leerPeriodo(dias);
    if (!periodo.ok) return periodo;
    const contexto = contextoDe(solicitante);
    const usuarioId = miembroId && (await this.cuentaDe(solicitante, miembroId));
    if (miembroId && !usuarioId) return exito({ movimientos: [], siguiente: null });
    const hechos = await this.registro.leer(contexto, {
      periodo: periodo.valor,
      usuarioId,
      tipos: grupo && tiposDeGrupo(grupo),
      despuesDe,
      cuantos: POR_PAGINA + 1,
    });
    const pagina = hechos.slice(0, POR_PAGINA);
    const ultimo = hechos.length > POR_PAGINA ? pagina.at(-1) : undefined;
    return exito({
      movimientos: await this.contar(solicitante, pagina),
      siguiente: ultimo ? { ocurridoEn: ultimo.ocurridoEn, id: ultimo.id } : null,
    });
  }

  /** Alguien de otra empresa es igual que alguien que no existe: no hizo nada aquí. */
  private async cuentaDe(solicitante: Solicitante, miembroId: string): Promise<string | null> {
    const { personas } = await this.empresa.leer(contextoDe(solicitante), []);
    return personas.find((p) => p.miembroId === miembroId)?.cuentaId ?? null;
  }

  private async contar(
    solicitante: Solicitante,
    hechos: readonly Hecho[],
  ): Promise<readonly Movimiento[]> {
    if (hechos.length === 0) return [];
    const contexto = contextoDe(solicitante);
    const cargas = hechos.map((h) => h.carga);
    const { personas, sedes, invitaciones } = await this.empresa.leer(
      contexto,
      idsDe('invitacionId', cargas),
    );
    const inventario = await this.inventario.leer(contexto, [...sedes.keys()]);
    const companias = await this.companias.leer(contexto, idsDe('companiaId', cargas));
    const autores = new Map(
      personas.map(({ cuentaId, miembroId, nombre }) => [cuentaId, { miembroId, nombre }]),
    );
    const nombres: Nombres = {
      modulo: this.modulo,
      companias,
      porId: new Map([
        ...inventario,
        ...sedes,
        ...invitaciones,
        ...personas.map((p) => [p.miembroId, p.nombre] as const),
      ]),
    };
    return hechos.map((h) => ({
      id: h.id,
      ocurridoEn: h.ocurridoEn,
      dispositivo: h.dispositivo,
      autor: esDeSoporte(h.tipo) ? null : (autores.get(h.usuarioId) ?? null),
      sede: (h.sedeId && sedes.get(h.sedeId)) ?? null,
      ...(esTipoEvento(h.tipo)
        ? { tipo: h.tipo, detalle: describirEvento(h.tipo, h.carga, nombres) }
        : { tipo: 'otro' as const, detalle: SIN_DETALLE }),
    }));
  }
}
