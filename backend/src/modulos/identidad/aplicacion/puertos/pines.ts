import type { ContextoCuenta } from './gestion-segundo-factor';

export interface PersonaConPin {
  readonly miembroId: string;
  readonly nombre: string;
}

/** Lo que muestra «¿Quién eres?» en un dispositivo compartido. */
export interface PersonasDelDispositivo {
  readonly dispositivo: string;
  readonly sede: string;
  readonly personas: readonly PersonaConPin[];
}

/** - admitido con hash null: esa persona no entra aquí con PIN; se responde igual que a uno equivocado. */
export type IntentoPin =
  | { readonly estado: 'admitido'; readonly hash: string | null }
  | { readonly estado: 'sin-dispositivo' }
  | { readonly estado: 'pide-contrasena' }
  | { readonly estado: 'dispositivo-bloqueado'; readonly hasta: Date };

export interface EntradaConPin {
  readonly dispositivo: string;
  readonly miembroId: string;
  /** El hash contra el que se comprobó: si cambió mientras tanto, no se abre nada. */
  readonly hashPin: string;
  readonly refresh: string;
  /** La sesión que tenía el navegador: se cierra en la misma transacción. */
  readonly refreshAnterior: string | null;
  readonly ip: string;
  readonly agente: string;
}

export interface SesionConPin {
  readonly sesionId: string;
  readonly cuentaId: string;
  readonly empresaId: string;
}

export interface MiPin {
  readonly activo: boolean;
  /** false para dueños, administradores y quien conectó la app de códigos: siempre entran con código. */
  readonly disponible: boolean;
  readonly hashContrasena: string;
}

/** PIN en dispositivos compartidos (#66, migración 0024). El token de la cookie llega a la base como su SHA-256. */
export interface RepositorioPines {
  /** null: el navegador no es un dispositivo compartido vigente. */
  personas(dispositivo: string): Promise<PersonasDelDispositivo | null>;
  /** Cuenta el intento antes de comprobarlo, por persona y por dispositivo, en un solo paso. */
  contarIntento(dispositivo: string, miembroId: string): Promise<IntentoPin>;
  /** true si con este fallo la persona quedó bloqueada en ese dispositivo. */
  registrarFallo(dispositivo: string, miembroId: string): Promise<boolean>;
  abrir(entrada: EntradaConPin): Promise<SesionConPin | null>;
  mio(ctx: ContextoCuenta): Promise<MiPin | null>;
  /** null lo quita. false si la contraseña cambió mientras tanto o la persona ya no puede tener PIN. */
  guardar(
    ctx: ContextoCuenta,
    hash: string | null,
    hashContrasena: string | null,
  ): Promise<boolean>;
}
