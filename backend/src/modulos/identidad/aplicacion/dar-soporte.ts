import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { TokenAcceso } from '../dominio/acceso';
import { leerMotivo } from '../dominio/motivo-soporte';
import { type ErrorGestion, erroresGestion } from './errores-gestion';
import type { FirmadorTokens } from './puertos/firmador';
import type { ContextoCuenta } from './puertos/gestion-segundo-factor';
import type { AgendaDeFines, RepositorioSoportes } from './puertos/soportes';
import {
  type Credenciales,
  type DependenciasGestion,
  fallarReautenticacion,
  reautenticar,
} from './reautenticar';

export interface VisitaDeSoporte {
  readonly accesoId: string;
  readonly acceso: TokenAcceso;
  readonly hotel: string;
}

const RECHAZOS = {
  hotel: erroresGestion.hotelInexistente,
  motivo: erroresGestion.motivoInvalido,
  'sin-permiso': erroresGestion.soloOperador,
} as const;

/**
 * Entrar a mirar un hotel para dar soporte y salir (#118, ADR-0044). Pide contraseña y código cada vez: una sesión de
 * operador vive hasta 30 días, y robada no debe alcanzar para leer todos los hoteles.
 */
export class DarSoporte {
  constructor(
    private readonly d: DependenciasGestion & {
      /** null sin llave de firma: responden 503. */
      readonly firmador: FirmadorTokens | null;
      readonly soportes: RepositorioSoportes;
      readonly agenda: AgendaDeFines;
    },
  ) {}

  async entrar(
    ctx: ContextoCuenta,
    visita: { readonly hotelId: string; readonly motivo: string },
    credenciales: Credenciales,
  ): Promise<Resultado<VisitaDeSoporte, ErrorGestion>> {
    const { firmador, soportes, agenda } = this.d;
    if (firmador === null) return fallo(erroresGestion.noConfigurada());
    const motivo = leerMotivo(visita.motivo);
    if (motivo === null) return fallo(erroresGestion.motivoInvalido());
    const prueba = await reautenticar(this.d, ctx, credenciales);
    if (!prueba.ok) return prueba;
    const r = await soportes.abrir(ctx, { hotelId: visita.hotelId, motivo }, prueba.valor);
    if (r === 'reautenticacion') return fallarReautenticacion(this.d, ctx);
    if (typeof r === 'string') return fallo(RECHAZOS[r]());
    agenda.alVencer(r.venceEn);
    const { cuentaId } = ctx;
    const acceso = await firmador.firmarSoporte(
      { cuentaId, empresaId: visita.hotelId, sesionId: r.accesoId },
      r.venceEn,
    );
    return exito({ accesoId: r.accesoId, acceso, hotel: r.hotel });
  }

  async salir(
    ctx: ContextoCuenta,
    accesoId: string | null,
  ): Promise<Resultado<void, ErrorGestion>> {
    return (await this.d.soportes.cerrar(ctx, accesoId))
      ? exito(undefined)
      : fallo(erroresGestion.soloOperador());
  }
}
