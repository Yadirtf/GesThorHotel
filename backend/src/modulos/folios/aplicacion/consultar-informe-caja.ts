import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import {
  type ErrorInforme,
  type FechasPedidas,
  leerPeriodo,
  tramoDe,
} from '../../../compartido/dominio/periodo-de-informe';
import { type ErrorCaja, errorCaja } from '../dominio/errores-caja';
import { type RecaudoPorMedio, recaudoPorMedio } from '../dominio/informe-caja';
import type { Retencion } from '../dominio/pago-compania';
import type { NombresDelEquipo, PosicionTurno } from './puertos/caja';
import type { EmpresaQuePaga, EmpresasQuePagan, ReservasPagadas } from './puertos/empresas';
import type {
  Anulacion,
  Devolucion,
  LectorInformeCaja,
  ResumenDeCajas,
  Senales,
} from './puertos/informe-caja';
import { type Persona, type Personas, personasDe, type TurnoVisto, turnoVisto } from './vista-caja';

const POR_PAGINA = 30;
const MAXIMO_RETENCIONES = 200;
const MAXIMO_SUCESOS = 100;

export interface VistaInformeCaja {
  readonly abiertas: ResumenDeCajas['abiertas'];
  readonly medios: readonly RecaudoPorMedio[];
  readonly personas: readonly {
    /** null: su cuenta ya no se puede nombrar. */
    readonly persona: Persona | null;
    readonly turnos: number;
    readonly medios: readonly RecaudoPorMedio[];
  }[];
  readonly retenciones: readonly {
    readonly empresa: EmpresaQuePaga;
    readonly retencion: Retencion;
    readonly persona: Persona | null;
    readonly cuantas: number;
    readonly vigente: Dinero;
    readonly anulado: Dinero;
  }[];
  readonly hayMasRetenciones: boolean;
  readonly anuladoDeAntes: readonly {
    readonly persona: Persona | null;
    readonly cuantas: number;
  }[];
}

export interface PaginaInformeCaja {
  readonly turnos: readonly (Senales & { readonly turno: TurnoVisto })[];
  /** null: no hay más. */
  readonly siguiente: PosicionTurno | null;
}

export interface DetalleVisto {
  readonly turno: TurnoVisto;
  readonly medios: readonly RecaudoPorMedio[];
  readonly devoluciones: readonly (Devolucion & { readonly reserva: number })[];
  readonly anulaciones: readonly (Anulacion & {
    /** El número de la reserva o el nombre de la empresa. */
    readonly de: { readonly reserva: number | null; readonly empresa: string | null };
    readonly persona: Persona | null;
  })[];
  readonly hayMasDevoluciones: boolean;
  readonly hayMasAnulaciones: boolean;
}

/** El informe de caja de la sede activa (#110): qué recibió cada persona, por medio, y lo que conviene mirar. */
export class ConsultarInformeCaja {
  constructor(
    private readonly cajas: LectorInformeCaja,
    private readonly equipo: NombresDelEquipo,
    private readonly empresas: EmpresasQuePagan,
    private readonly reservas: ReservasPagadas,
  ) {}

  async resumen(
    solicitante: Solicitante,
    fechas: FechasPedidas,
  ): Promise<Resultado<VistaInformeCaja, ErrorInforme>> {
    const periodo = leerPeriodo(fechas, 'mes');
    if (!periodo.ok) return periodo;
    const contexto = contextoDe(solicitante);
    const tramo = tramoDe(periodo.valor);
    const leido = await this.cajas.resumen(contexto, tramo, MAXIMO_RETENCIONES + 1);
    const retenciones = leido.retenciones.slice(0, MAXIMO_RETENCIONES);
    const personas = await personasDe(this.equipo, contexto);
    const empresas = await this.empresas.varias(contexto, unicos(retenciones, 'companiaId'));
    return exito({
      abiertas: leido.abiertas,
      medios: recaudoPorMedio(leido.anotado),
      personas: leido.cajas
        .map(({ cuentaId, turnos }) => ({
          persona: personas.get(cuentaId) ?? null,
          turnos,
          medios: recaudoPorMedio(leido.anotado.filter((a) => a.cuentaId === cuentaId)),
        }))
        .toSorted((a, b) => porNombre(a.persona, b.persona)),
      retenciones: retenciones.map(({ companiaId, cuentaId, ...resto }) => ({
        ...resto,
        empresa: exigir(empresas.get(companiaId)),
        persona: personas.get(cuentaId) ?? null,
      })),
      hayMasRetenciones: leido.retenciones.length > MAXIMO_RETENCIONES,
      anuladoDeAntes: leido.anuladoDeAntes.map(({ cuentaId, cuantas }) => ({
        ...{ persona: quienFue(cuentaId, personas), cuantas },
      })),
    });
  }

  async turnos(
    solicitante: Solicitante,
    fechas: FechasPedidas,
    despuesDe: PosicionTurno | null,
  ): Promise<Resultado<PaginaInformeCaja, ErrorInforme>> {
    const periodo = leerPeriodo(fechas, 'mes');
    if (!periodo.ok) return periodo;
    const contexto = contextoDe(solicitante);
    const leidos = await this.cajas.turnos(contexto, tramoDe(periodo.valor), {
      ...{ despuesDe, cuantos: POR_PAGINA + 1 },
    });
    if (leidos.length === 0) return exito({ turnos: [], siguiente: null });
    const personas = await personasDe(this.equipo, contexto);
    const pagina = leidos.slice(0, POR_PAGINA);
    const ultimo = leidos.length > POR_PAGINA ? pagina.at(-1)?.turno : undefined;
    return exito({
      turnos: pagina.map(({ senales, ...leido }) => ({
        ...senales,
        turno: turnoVisto(leido, personas, solicitante.cuentaId),
      })),
      siguiente: ultimo ? { abiertoEn: ultimo.abiertoEn, id: ultimo.id } : null,
    });
  }

  /** La que sigue abierta responde igual que una que no existe: todavía no se dice cuánto tiene. */
  async turno(
    solicitante: Solicitante,
    turnoId: string,
  ): Promise<Resultado<DetalleVisto, ErrorCaja>> {
    const contexto = contextoDe(solicitante);
    const caja = await this.cajas.detalle(contexto, turnoId, MAXIMO_SUCESOS + 1);
    if (!caja) return fallo(errorCaja('caja.no_encontrada'));
    const devoluciones = caja.devoluciones.slice(0, MAXIMO_SUCESOS);
    const anulaciones = caja.anulaciones.slice(0, MAXIMO_SUCESOS);
    const personas = await personasDe(this.equipo, contexto);
    const deReservas = anulaciones.flatMap((a) => (a.clase === 'pago-empresa' ? [] : a));
    const deEmpresas = anulaciones.flatMap((a) => (a.clase === 'pago-empresa' ? a : []));
    const numeros = await this.reservas.leer(
      contexto,
      unicos([...devoluciones, ...deReservas], 'reservaId'),
    );
    const empresas = await this.empresas.varias(contexto, unicos(deEmpresas, 'companiaId'));
    const numero = (reservaId: string) => exigir(numeros.get(reservaId)).numero;
    return exito({
      turno: turnoVisto(caja.leido, personas, solicitante.cuentaId),
      medios: recaudoPorMedio(caja.anotado),
      devoluciones: devoluciones.map((d) => ({ ...d, reserva: numero(d.reservaId) })),
      anulaciones: anulaciones.map((a) => ({
        ...a,
        de:
          a.clase === 'pago-empresa'
            ? { reserva: null, empresa: exigir(empresas.get(a.companiaId)).razonSocial }
            : { reserva: numero(a.reservaId), empresa: null },
        persona: quienFue(a.cuentaId, personas),
      })),
      hayMasDevoluciones: caja.devoluciones.length > MAXIMO_SUCESOS,
      hayMasAnulaciones: caja.anulaciones.length > MAXIMO_SUCESOS,
    });
  }
}

const quienFue = (cuentaId: string | null, personas: Personas): Persona | null =>
  (cuentaId && personas.get(cuentaId)) || null;

const unicos = <C extends string>(filas: readonly Readonly<Record<C, string>>[], campo: C) => [
  ...new Set(filas.map((f) => f[campo])),
];

/** Sin nombre van al final. */
const porNombre = (a: Persona | null, b: Persona | null): number =>
  a && b ? a.nombre.localeCompare(b.nombre, 'es') : Number(!a) - Number(!b);

function exigir<T>(leido: T | undefined): T {
  if (leido === undefined) throw new Error('La caja apunta a algo que no se puede leer');
  return leido;
}
