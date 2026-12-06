import type { SaludDependencia } from '../../dominio/estado-salud';

/** Revisa si una dependencia externa (base de datos, colas, CONTA...) responde. */
export interface SondaDependencia {
  revisar(): Promise<SaludDependencia>;
}

export const SONDAS_DEPENDENCIAS = Symbol('SondasDependencias');
