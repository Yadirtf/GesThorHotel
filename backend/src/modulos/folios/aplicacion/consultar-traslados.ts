import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import type { Traslado } from '../dominio/traslado';
import type {
  EmpresaQuePaga,
  LectorDeEmpresa,
  NombresDeEmpresas,
  PermisosDeHuespedes,
} from './puertos/empresas';
import type { RepositorioFolios } from './puertos/folios';
import type { CompaniasConCredito } from './puertos/garantias';
import { hoyEnHotel } from './vista-folio';

/** Una empresa, o que la hay sin decir cuál. */
export interface EmpresaDeLaCuenta {
  /** null en los tres: quien se aloja retiró su permiso, o el que dio no la incluye (ADR-0026, punto 13). */
  readonly companiaId: string | null;
  readonly razonSocial: string | null;
  readonly nit: string | null;
  readonly archivada: boolean;
  /** Si tiene plazo para pagar después. Ni cuánto ni hasta cuándo: recepción no lo ve. */
  readonly conCredito: boolean;
}

export interface TrasladoVisto extends Omit<Traslado, 'companiaId' | 'plazoDias' | 'reservaId'> {
  readonly companiaId: string | null;
  readonly razonSocial: string | null;
}

export interface VistaTraslados {
  /** La que se le factura a esta reserva; null: ninguna. */
  readonly empresa: EmpresaDeLaCuenta | null;
  /** Desde qué día se puede pasar aunque no haya check-in; null: ya se puede. */
  readonly desde: Fecha | null;
  readonly traslados: readonly TrasladoVisto[];
}

/** Lo de esta cuenta que paga una empresa, y a cuál se le pasaría lo que falta (#101). */
export class ConsultarTraslados {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly companias: LectorDeEmpresa<EmpresaQuePaga>,
    private readonly conCredito: CompaniasConCredito,
    private readonly nombres: NombresDeEmpresas,
    private readonly huespedes: PermisosDeHuespedes,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    reservaId: string,
  ): Promise<Resultado<VistaTraslados, ErrorFolio>> {
    const contexto = contextoDe(solicitante);
    const leida = await this.folios.leer(contexto, reservaId);
    if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
    const { companiaId, huespedId, firmeDesde } = leida.cuenta;
    const [compania, fiadas, nombres, permisos] = await Promise.all([
      companiaId === null ? null : this.companias.leer(contexto, companiaId),
      this.conCredito.leer(contexto, companiaId === null ? [] : [companiaId]),
      this.nombres.leer(contexto, [...new Set(leida.traslados.map((t) => t.companiaId))]),
      this.huespedes.leer(contexto, huespedId === null ? [] : [huespedId]),
    ]);
    const seDice = huespedId === null || permisos.get(huespedId)?.cubreCompania === true;
    return exito({
      empresa: compania && {
        ...(seDice ? cualEs(compania) : OCULTA),
        ...{ archivada: compania.archivada, conCredito: fiadas.has(compania.companiaId) },
      },
      desde: firmeDesde && hoyEnHotel(this.reloj.ahora()) < firmeDesde ? firmeDesde : null,
      traslados: leida.traslados.map(({ id, cuenta, monto, anulacion, registradoEn, ...t }) => {
        const razonSocial = nombres.get(t.companiaId);
        if (razonSocial === undefined) throw new Error('Un traslado apunta a otra empresa');
        const empresa = seDice ? { companiaId: t.companiaId, razonSocial } : OCULTA;
        return {
          ...{ id, cuenta, monto, anulacion, registradoEn },
          ...{ companiaId: empresa.companiaId, razonSocial: empresa.razonSocial },
        };
      }),
    });
  }
}

const OCULTA = { companiaId: null, razonSocial: null, nit: null };
const cualEs = ({ companiaId, razonSocial, nit }: EmpresaQuePaga) => ({
  ...{ companiaId, razonSocial, nit },
});
