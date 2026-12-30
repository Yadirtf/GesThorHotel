import type { ReclamosAcceso } from '../../dominio/acceso';
import type { ContextoCuenta, PruebaReautenticacion } from './gestion-segundo-factor';

/** El acceso recién abierto: a qué hotel y hasta cuándo. */
export interface SoporteAbierto {
  readonly accesoId: string;
  /** Razón social del hotel que se mira. */
  readonly hotel: string;
  readonly venceEn: Date;
}

/** Accesos de soporte (#118, ADR-0044), por las funciones de las migraciones 0068 y 0069. */
export interface RepositorioSoportes {
  /** Cierra el que la persona tuviera abierto. La base vuelve a confirmar operador, contraseña y código. */
  abrir(
    ctx: ContextoCuenta,
    visita: { readonly hotelId: string; readonly motivo: string },
    prueba: PruebaReautenticacion,
  ): Promise<SoporteAbierto | 'hotel' | 'reautenticacion' | 'sin-permiso' | 'motivo'>;
  /**
   * Cierra ese, o con null el que esté abierto; si ya no lo está, no hace nada. Una salida que llega tarde no debe cerrar el
   * que se abrió después. False si ya no es operador.
   */
  cerrar(ctx: ContextoCuenta, accesoId: string | null): Promise<boolean>;
  /**
   * El acceso del token sigue vivo y quien lo abrió sigue siendo operador. Desde aquí toda la petición es de soporte:
   * la base solo deja leer y no muestra huéspedes.
   */
  enCurso(reclamos: ReclamosAcceso): Promise<boolean>;
}

/** Anota el fin de un acceso cuando vence, sin esperar a la purga de cada hora. */
export interface AgendaDeFines {
  alVencer(venceEn: Date): void;
}
