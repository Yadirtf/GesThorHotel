import type { Resultado } from '@gesthor/dominio';

/** Lo que dura cada entrada. No se alarga (ADR-0044). */
export const MINUTOS_DE_VISITA = 30;
const MINUTO = 60_000;

export interface AccesoAbierto {
  readonly accesoId: string;
  readonly hotelId: string;
  /** Dónde estaba el historial al entrar: al salir se vuelve ahí, para que «Atrás» no abra esas pantallas con el hotel propio. */
  readonly desde: number | null;
}

/** Por qué dejó de mirar. `cerrada`: la API dijo que ya no sirve antes de tiempo. `sin-cerrar`: salió, pero la API no lo confirmó. */
export type MotivoFin = 'salio' | 'tiempo' | 'cerrada' | 'recargo' | 'sin-cerrar';

/**
 * - mirando: todo lo que se lee es de ese hotel, hasta `hasta` (en milisegundos).
 * - saliendo: ya no se lee nada de él; falta volver a la consola y, si aún sirve, cerrar el acceso.
 */
export type Visita =
  | { readonly estado: 'ninguna' }
  | (AccesoAbierto & {
      readonly estado: 'mirando';
      readonly hotel: string;
      readonly hasta: number;
    })
  | (AccesoAbierto & {
      readonly estado: 'saliendo';
      /** null: al recargar ya no se sabe cómo se llama. */
      readonly hotel: string | null;
      readonly motivo: MotivoFin;
    });

export const minutosQueQuedan = (hasta: number, ahora: number): number =>
  Math.max(0, Math.ceil((hasta - ahora) / MINUTO));

export const finDeVisita = (ahora: number): number => ahora + MINUTOS_DE_VISITA * MINUTO;

/** La API dejó de aceptarlo: si ya casi era la hora, fue por eso. Los relojes no van exactos. */
export const motivoDeCorte = (hasta: number, ahora: number): MotivoFin =>
  hasta - ahora <= MINUTO ? 'tiempo' : 'cerrada';

/** Contraseña y uno de los dos códigos. */
export interface IdentidadDeSoporte {
  readonly contrasena: string;
  readonly codigo: { readonly tipo: 'app' | 'recuperacion'; readonly codigo: string };
}

export interface PedidoDeVisita {
  readonly hotelId: string;
  readonly desde: number | null;
  readonly motivo: string;
  readonly identidad: IdentidadDeSoporte;
}

export interface VisitaAbierta {
  readonly accesoId: string;
  readonly token: string;
  readonly hotel: string;
}

export type ErrorEntrar =
  | { readonly tipo: 'identidad' }
  | { readonly tipo: 'bloqueada'; readonly mensaje: string }
  | { readonly tipo: 'tope' }
  /** Pudo haberse abierto. */
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'no-disponible' }
  | { readonly tipo: 'motivo' }
  | { readonly tipo: 'inexistente' }
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'inesperado' };

/** `sin-red`: vale la pena repetirlo. `sin-saber`: respondió otra cosa; el acceso se acaba solo. */
export type AlCerrar = Promise<'cerrado' | 'sin-red' | 'sin-saber'>;

export type AlEntrar = Promise<Resultado<VisitaAbierta, ErrorEntrar>>;
