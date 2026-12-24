import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Personas, sedes e invitaciones de la empresa: los da empresas (su DirectorioEmpresa). */
export interface NombresDeEmpresa {
  leer(
    contexto: ContextoEmpresa,
    invitaciones: readonly string[],
  ): Promise<{
    readonly personas: readonly {
      readonly miembroId: string;
      readonly cuentaId: string;
      readonly nombre: string;
    }[];
    readonly sedes: ReadonlyMap<string, string>;
    readonly invitaciones: ReadonlyMap<string, string>;
  }>;
}

/** Empresas y agencias a las que factura el hotel: los da companias (su NombresCompanias). */
export interface NombresDeCompanias {
  leer(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;
}

/** Pisos y tipos de habitación: los da habitaciones (su NombresInventario). */
export interface NombresDeInventario {
  /** De todas esas sedes, también las desactivadas: su historial sigue siendo del hotel. */
  leer(contexto: ContextoEmpresa, sedes: readonly string[]): Promise<ReadonlyMap<string, string>>;
}
