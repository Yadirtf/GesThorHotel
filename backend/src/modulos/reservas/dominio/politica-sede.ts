import { type ErrorDominio, errorDominio, exito, fallo, type Resultado } from '@gesthor/dominio';

/** Hasta cuántos días antes de la entrada se cancela sin costo; 0 es hasta la hora de entrada de ese día. */
export const DIAS_CANCELACION_GRATIS = [0, 1, 3, 7] as const;
export type DiasCancelacionGratis = (typeof DIAS_CANCELACION_GRATIS)[number];

/** Las condiciones de una sede para una reserva (#70). Las horas son «HH:00», en la hora del hotel. */
export interface PoliticaSede {
  readonly horaEntrada: string;
  readonly horaSalida: string;
  /**
   * `null`: cancelar tarde o no llegar no cuesta. Si no, el hotel cobra lo que permite la Ley 300 de 1996, art. 65:
   * el 20 % del precio total. Por eso no hay un campo para elegir cuánto; el cálculo es de #95. La otra salida de la
   * ley, quedarse con el anticipo, exige haberlo pactado al vender: no se ofrece (ADR-0024).
   */
  readonly diasCancelacionGratis: DiasCancelacionGratis | null;
  readonly recibeNinos: boolean;
  readonly recibeMascotas: boolean;
}

/** `numero` identifica la versión y no cambia nunca; 0 son las de por defecto, que nadie ha guardado. */
export interface PoliticaVigente extends PoliticaSede {
  readonly numero: number;
}

/** Sin cobro por cancelar: el hotel que quiera cobrarlo lo elige. */
export const POLITICA_POR_DEFECTO: PoliticaSede = {
  horaEntrada: '15:00',
  horaSalida: '12:00',
  diasCancelacionGratis: null,
  recibeNinos: true,
  recibeMascotas: false,
};

const MENSAJES = {
  'politicas.horas_invalidas': 'Elige un check-out a la misma hora del check-in o antes',
  'politicas.version_vieja': 'Alguien más cambió estas políticas. Revísalas antes de guardar',
} as const;

export type CodigoErrorPoliticas = keyof typeof MENSAJES;
export type ErrorPoliticas = ErrorDominio<CodigoErrorPoliticas>;

const errorPoliticas = (codigo: CodigoErrorPoliticas): ErrorPoliticas =>
  errorDominio(codigo, MENSAJES[codigo]);

const CAMPOS = Object.keys(POLITICA_POR_DEFECTO) as readonly (keyof PoliticaSede)[];

const mismaPolitica = (a: PoliticaSede, b: PoliticaSede): boolean =>
  CAMPOS.every((campo) => a[campo] === b[campo]);

/**
 * La versión que sigue a `vigente`, o la misma si no cambia nada (un reintento no es un conflicto). `vista` es el
 * número que tenía quien la pide: si ya hay otra, decide de nuevo con la actual a la vista.
 */
export function siguientePolitica(
  vigente: PoliticaVigente,
  vista: number,
  pedida: PoliticaSede,
): Resultado<PoliticaVigente, ErrorPoliticas> {
  // «HH:00» se ordena igual como texto que como hora.
  if (pedida.horaSalida > pedida.horaEntrada) {
    return fallo(errorPoliticas('politicas.horas_invalidas'));
  }
  if (vigente.numero > 0 && mismaPolitica(vigente, pedida)) return exito(vigente);
  // La primera reserva guarda las de por defecto como versión 1 (#80): quien vio la 0 vio lo mismo.
  const vioLoMismo =
    vista === vigente.numero || (vista === 0 && mismaPolitica(vigente, POLITICA_POR_DEFECTO));
  if (!vioLoMismo) return fallo(errorPoliticas('politicas.version_vieja'));
  return exito({ ...pedida, numero: vigente.numero + 1 });
}
