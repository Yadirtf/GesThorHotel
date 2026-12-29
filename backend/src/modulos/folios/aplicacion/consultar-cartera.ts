import type { Dinero } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { tienePermiso } from '../../../compartido/dominio/permisos';
import type { NombresDelEquipo } from './puertos/caja';
import type {
  CuentaPasada,
  LectorDeCartera,
  LoPagado,
  PosicionCartera,
  SaldoDeCompania,
} from './puertos/cartera';
import type {
  EmpresaFiada,
  LectorDeEmpresa,
  NombresDeEmpresas,
  ReservaPagada,
  ReservasPagadas,
} from './puertos/empresas';
import { type Personas, personasDe } from './vista-caja';

const MAXIMO_EMPRESAS = 100;
const POR_PAGINA = 50;

export type RenglonVisto = (CuentaPasada & ReservaPagada) | LoPagado;

export interface EstadoDeCuenta {
  readonly compania: EmpresaFiada;
  /** En las sedes que esta persona puede cobrar. */
  readonly saldo: Dinero;
  /** De las demás solo se sabe cuánto: también cuenta para su tope. */
  readonly enOtrasSedes: Dinero;
  /** Lo que se puede cobrar en la sede activa. */
  readonly saldoEnSede: Dinero;
  readonly renglones: readonly RenglonVisto[];
  /** Cómo se llama cada persona del equipo que anotó o deshizo algo. */
  readonly personas: Personas;
  /** null: no hay más. */
  readonly siguiente: PosicionCartera | null;
}

/** Cuánto le deben las empresas al hotel y por cuáles reservas, y qué han pagado (#101). Nunca dice quién se alojó. */
export class ConsultarCartera {
  constructor(
    private readonly cartera: LectorDeCartera,
    private readonly companias: LectorDeEmpresa<EmpresaFiada>,
    private readonly nombres: NombresDeEmpresas,
    private readonly reservas: ReservasPagadas,
    private readonly equipo: NombresDelEquipo,
  ) {}

  async empresas(solicitante: Solicitante): Promise<{
    readonly empresas: readonly (SaldoDeCompania & { readonly razonSocial: string })[];
    readonly hayMas: boolean;
  }> {
    const contexto = dondeCobra(solicitante);
    const saldos = await this.cartera.saldos(contexto, MAXIMO_EMPRESAS + 1);
    const nombres = await this.nombres.leer(
      contexto,
      saldos.map((s) => s.companiaId),
    );
    return {
      empresas: saldos.slice(0, MAXIMO_EMPRESAS).map((s) => ({
        ...s,
        razonSocial: exigir(nombres.get(s.companiaId)),
      })),
      hayMas: saldos.length > MAXIMO_EMPRESAS,
    };
  }

  /** null: esa empresa no existe en el hotel. */
  async estadoDeCuenta(
    solicitante: Solicitante,
    companiaId: string,
    despuesDe: PosicionCartera | null,
  ): Promise<EstadoDeCuenta | null> {
    const contexto = dondeCobra(solicitante);
    const compania = await this.companias.leer(contexto, companiaId);
    if (!compania) return null;
    const pagina = { despuesDe, cuantos: POR_PAGINA + 1 };
    const leido = await this.cartera.deCompania(contexto, companiaId, pagina);
    const renglones = leido.renglones.slice(0, POR_PAGINA);
    const [numeros, personas] = await Promise.all([
      this.reservas.leer(contexto, [
        ...new Set(renglones.flatMap((r) => (r.clase === 'cuenta' ? r.reservaId : []))),
      ]),
      personasDe(this.equipo, contexto),
    ]);
    const ultimo = leido.renglones.length > POR_PAGINA ? renglones.at(-1) : undefined;
    return {
      ...{ compania, personas, saldo: leido.saldo, saldoEnSede: leido.saldoEnSede },
      enOtrasSedes: leido.saldoDelHotel.restar(leido.saldo),
      renglones: renglones.map((r) =>
        r.clase === 'cuenta' ? { ...r, ...exigir(numeros.get(r.reservaId)) } : r,
      ),
      siguiente: ultimo ? { registradoEn: ultimo.registradoEn, id: ultimo.id } : null,
    };
  }
}

/** Entrar a una sede no basta: quien es contador en una y camarera en otra solo cobra en la primera. */
function dondeCobra(solicitante: Solicitante): ContextoEmpresa {
  const { sedes } = solicitante.acceso;
  return {
    ...contextoDe(solicitante),
    sedesPermitidas: sedes.filter((s) => tienePermiso(s.rol, 'cartera.ver')).map((s) => s.sedeId),
  };
}

function exigir<T>(leido: T | undefined): T {
  if (leido === undefined) throw new Error('Un traslado apunta a algo que no se puede leer');
  return leido;
}
