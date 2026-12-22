import type { Resultado } from '@gesthor/dominio';

/** Hasta cuántos días antes se cancela gratis; 0 es hasta la hora de check-in. */
export type DiasGratis = 0 | 1 | 3 | 7;

/** Las condiciones de la sede para una reserva. Las horas llegan como «HH:00». */
export interface Politicas {
  readonly horaEntrada: string;
  readonly horaSalida: string;
  /** null: cancelar tarde o no llegar no cuesta. */
  readonly diasCancelacionGratis: DiasGratis | null;
  readonly recibeNinos: boolean;
  readonly recibeMascotas: boolean;
}

/** Con versión 0 nadie las ha guardado: son las de por defecto. */
export interface PoliticasVigentes extends Politicas {
  readonly version: number;
}

export type Campos = Readonly<Record<string, string>>;

export type ErrorPoliticas =
  | { readonly tipo: 'sin-conexion' | 'inesperado' | 'sin-permiso' | 'version-vieja' }
  | { readonly tipo: 'datos'; readonly campos: Campos }
  /** Otra persona las cambió mientras tanto: las que quedaron. */
  | { readonly tipo: 'cambio-otro'; readonly ahora: PoliticasVigentes };

export type Respuesta<T> = Promise<Resultado<T, ErrorPoliticas>>;

type SiNo = 'si' | 'no';

/** Lo que se elige en el formulario. El plazo se conserva aunque no se cobre, por si se arrepienten. */
export interface PoliticasElegidas {
  readonly horaEntrada: string;
  readonly horaSalida: string;
  readonly cobra: SiNo;
  readonly dias: `${DiasGratis}`;
  readonly ninos: SiNo;
  readonly mascotas: SiNo;
}

const DIAS: Readonly<Record<`${DiasGratis}`, DiasGratis>> = { 0: 0, 1: 1, 3: 3, 7: 7 };
const siNo = (valor: boolean): SiNo => (valor ? 'si' : 'no');

export const aElegidas = (p: Politicas): PoliticasElegidas => ({
  horaEntrada: p.horaEntrada,
  horaSalida: p.horaSalida,
  cobra: siNo(p.diasCancelacionGratis !== null),
  dias: `${p.diasCancelacionGratis ?? 1}`,
  ninos: siNo(p.recibeNinos),
  mascotas: siNo(p.recibeMascotas),
});

export const dePoliticasElegidas = (e: PoliticasElegidas): Politicas => ({
  horaEntrada: e.horaEntrada,
  horaSalida: e.horaSalida,
  diasCancelacionGratis: e.cobra === 'si' ? DIAS[e.dias] : null,
  recibeNinos: e.ninos === 'si',
  recibeMascotas: e.mascotas === 'si',
});

/** «HH:00» se ordena igual como texto que como hora. */
export const validarPoliticas = ({ horaEntrada, horaSalida }: PoliticasElegidas): Campos =>
  horaSalida > horaEntrada
    ? { horaSalida: 'Elige un check-out a la misma hora del check-in o antes' }
    : {};
