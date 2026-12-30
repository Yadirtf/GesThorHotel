import { Dinero, fallo, type Resultado } from '@gesthor/dominio';
import { sql, type SQL } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CreditoDeCompania } from '../../companias';
import type { SedeVendible } from '../../empresas';
import type { CierreDeEstadia, CuentaDeReserva } from '../../reservas';
import type {
  CambiosFolio,
  CuentaConMovimientos,
  RepositorioFolios,
} from '../aplicacion/puertos/folios';
import type { ProveedorFacturacion } from '../aplicacion/puertos/proveedor-facturacion';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import type { Cuenta } from '../dominio/folio';
import type { Medio, MotivoAnulacion, Movimiento, MovimientoNuevo } from '../dominio/movimiento';
import { deudaDe, posicionEnSede } from './deuda-pg';
import { guardarRepartos, leerRepartos } from './repartos-pg';
import { esDeSuCaja, tieneCaja } from './su-caja-pg';
import { CHOQUES_TRASLADO, guardarTraslado, leerTraslados } from './traslados-pg';
import { turnoDeFolios } from './turno-de-folios';

type FilaMovimiento = {
  readonly id: string;
  readonly reservaId: string;
  readonly monto: string;
  readonly registradoEn: string;
  readonly anulaId: string | null;
  readonly motivo: MotivoAnulacion | null;
} & (
  | {
      readonly tipo: 'consumo';
      readonly concepto: string;
      readonly medio: null;
      readonly cuenta: 1;
    }
  | {
      readonly tipo: 'pago';
      readonly concepto: null;
      readonly medio: Medio;
      readonly cuenta: number;
    }
) &
  Record<string, unknown>;

/** Consumos, pagos y traslados en PostgreSQL, con gesthor_app y RLS. Lo vendido se lo pide a reservas (ADR-0014, ADR-0024). */
export class RepositorioFoliosPg implements RepositorioFolios {
  /** Siempre primero este turno y después el de las ventas, que toma `retener`: nunca al revés. */
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly reservas: CuentaDeReserva,
    private readonly companias: CreditoDeCompania,
    private readonly sede: SedeVendible,
    private readonly cierres: CierreDeEstadia,
    private readonly facturacion: ProveedorFacturacion,
  ) {
    this.escrituras = turnoDeFolios(ejecutor);
  }

  leer(contexto: ContextoEmpresa, reservaId: string): Promise<CuentaConMovimientos | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) =>
      this.conMovimientos(tx, await this.reservas.leer(compartir(tx), reservaId)),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosFolio) => Promise<Resultado<T, ErrorFolio>>,
  ): Promise<Resultado<T, ErrorFolio>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) =>
        trabajo({
          retener: async (reservaId) =>
            this.conMovimientos(
              tx,
              await this.reservas.retener(compartir(tx), contexto, reservaId),
            ),
          movimiento: async (id) => (await leer(tx, sql`AND id = ${id}`))[0] ?? null,
          tieneCaja: () => tieneCaja(tx, contexto.usuarioId),
          esDeSuCaja: (id) => esDeSuCaja(tx, contexto.usuarioId, 'movimientos_folio', id),
          anotar: (movimiento) => anotar(tx, movimiento),
          repartir: (reservaId, version, cargos) => guardarRepartos(tx, reservaId, version, cargos),
          traslado: async (id) => (await leerTraslados(tx, sql`AND id = ${id}`))[0] ?? null,
          trasladar: async (traslado) => {
            // Apagar la sede espera, y al seguir ve esta deuda. Si ya se apagó, desde ella no se pasa nada.
            if (!traslado.anulacion && !(await this.sede.retenerActiva(compartir(tx))))
              throw new ChoqueDeBase(SEDE_APAGADA);
            return guardarTraslado(tx, traslado);
          },
          posicionEnSede: (companiaId) => posicionEnSede(tx, companiaId),
          retenerCredito: async (companiaId) => {
            const compania = await this.companias.retener(compartir(tx), companiaId);
            // Se suma después de bloquearla: antes se perdería lo que otra sede acaba de pasarle.
            return compania && { ...compania, deuda: await deudaDe(tx, companiaId) };
          },
          reservaDeSalida: (id) => this.cierres.reservaDe(compartir(tx), id),
          cerrar: (reservaId, id) => this.cierres.cerrar(compartir(tx), reservaId, id),
          acortar: (reservaId, salida) => this.cierres.acortar(compartir(tx), reservaId, salida),
          reabrir: (reservaId) => this.cierres.reabrir(compartir(tx), reservaId),
          registrar: (evento) => registrarEventos(tx, [evento]),
        }),
      );
    } catch (causa) {
      const codigo: unknown = causa instanceof ChoqueDeBase ? causa.codigo : null;
      if (esChoque(codigo)) return fallo(errorFolio(codigo));
      throw causa;
    }
  }

  private async conMovimientos(
    tx: Transaccion,
    cuenta: Cuenta | null,
  ): Promise<CuentaConMovimientos | null> {
    if (!cuenta) return null;
    return {
      cuenta,
      movimientos: await leer(tx, sql`AND reserva_id = ${cuenta.reservaId}`),
      repartos: await leerRepartos(tx, cuenta.reservaId),
      traslados: await leerTraslados(tx, sql`AND reserva_id = ${cuenta.reservaId}`),
      integracion: this.facturacion.integracion,
    };
  }
}

const CHOQUES = {
  // El id ya existe en otra sede de la empresa, que desde aquí no se ve.
  movimientos_folio_pkey: 'folio.id_en_uso',
  movimientos_folio_una_anulacion: 'folio.ya_anulado',
  salidas_pkey: 'salida.id_en_uso',
  ...CHOQUES_TRASLADO,
} as const;
const SEDE_APAGADA = 'folio.reserva_no_encontrada';
type Choque = (typeof CHOQUES)[keyof typeof CHOQUES] | typeof SEDE_APAGADA;
const esChoque = (codigo: unknown): codigo is Choque =>
  ([...Object.values(CHOQUES), SEDE_APAGADA] as unknown[]).includes(codigo);

const COLUMNAS = sql`id, reserva_id AS "reservaId", tipo, monto::text, concepto, medio, cuenta::int, motivo,
  anula_id AS "anulaId",
  to_char(registrado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registradoEn"`;

async function leer(tx: Transaccion, resto: SQL): Promise<readonly Movimiento[]> {
  const { rows } = await tx.execute<FilaMovimiento>(sql`
    SELECT ${COLUMNAS} FROM movimientos_folio WHERE ${EN_SEDE} ${resto} ORDER BY registrado_en, id`);
  return rows.map(aMovimiento);
}

async function anotar(tx: Transaccion, m: MovimientoNuevo): Promise<Movimiento> {
  const { rows } = await traducirChoques(
    tx.execute<FilaMovimiento>(sql`
      INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio,
        cuenta, anula_id, motivo)
      VALUES (${LLAVE_SEDE}, ${m.id}, ${m.reservaId}, ${m.tipo}, ${m.monto.aTexto()}, ${m.concepto}, ${m.medio},
        ${m.cuenta}, ${m.anulacion?.anulaId ?? null}, ${m.anulacion?.motivo ?? null})
      RETURNING ${COLUMNAS}`),
    CHOQUES,
  );
  const [fila] = rows;
  if (!fila) throw new Error('El movimiento no se guardó');
  return aMovimiento(fila);
}

const TIPOS: ReadonlySet<string> = new Set(['consumo', 'pago']);

function aMovimiento({
  monto,
  registradoEn,
  anulaId,
  motivo,
  ...fila
}: FilaMovimiento): Movimiento {
  const leido = Dinero.deTexto(monto);
  if (!leido.ok) throw new Error('La base devolvió un monto ilegible');
  // Uno que agregó una versión más nueva: saltárselo daría un saldo equivocado.
  if (!TIPOS.has(fila.tipo)) throw new Error('La base devolvió un tipo de movimiento desconocido');
  const anulacion = anulaId && motivo ? { anulaId, motivo } : null;
  return { ...fila, monto: leido.valor, anulacion, registradoEn: new Date(registradoEn) };
}
