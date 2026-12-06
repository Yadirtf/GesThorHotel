/** Configuración ya validada que reciben los demás módulos. Nunca incluye secretos en logs. */
export interface Configuracion {
  readonly entorno: 'development' | 'test' | 'production';
  readonly puerto: number;
  readonly nivelRegistro: string;
  readonly origenesCors: readonly string[];
  readonly urlBaseDatos: string | undefined;
  readonly version: string;
}

export const CONFIGURACION = Symbol('Configuracion');
