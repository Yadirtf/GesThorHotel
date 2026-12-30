import type { Detalle } from './actividad';

/** Las piezas con las que se arma cada frase. */
export type Contar = (detalle: Detalle, autor?: string | null) => string;

export const con =
  (verbo: string, cosa: string, siNoHay: string): Contar =>
  ({ referencia }) =>
    referencia ? `${verbo} ${cosa} ${referencia}` : `${verbo} ${siNoHay}`;
export const sede = (verbo: string) => con(verbo, 'la sede', 'una sede');
export const piso = (verbo: string) => con(verbo, 'el piso', 'un piso');
export const tipoDe = (verbo: string) => con(verbo, 'el tipo', 'un tipo de habitación');
export const habitacion = (verbo: string) => con(verbo, 'la habitación', 'una habitación');
export const temporada = (verbo: string) => con(verbo, 'la temporada', 'una temporada');
export const plan = (verbo: string) => con(verbo, 'el plan', 'un plan');
export const compania = (verbo: string) => con(verbo, 'la empresa', 'una empresa');
export type Notas = Partial<Record<NonNullable<Detalle['variante']>, string>>;
export const reserva =
  (verbo: string, notas: Notas = {}): Contar =>
  (d) =>
    `${con(verbo, 'la reserva', 'una reserva')(d)}${(d.variante && notas[d.variante]) ?? ''}`;
export const paraGrupo = (verbo: string, preposicion: 'para el' | 'del') =>
  con(verbo, `${preposicion} grupo`, preposicion === 'del' ? 'de un grupo' : 'para un grupo');
export const enCuenta = (verbo: string) =>
  con(verbo, 'en la cuenta de la reserva', 'en la cuenta de una reserva');
export const persona = (verbo: string, preposicion = 'a') =>
  con(verbo, preposicion, `${preposicion} alguien del equipo`);
export const modulo = (verbo: string) => con(verbo, 'el módulo', 'un módulo');
export const delModulo = (verbo: string) => con(verbo, 'del módulo', 'de un módulo');
/** Lo que GesThorHotel retira antes de que termine (#112). */
export const COMO_SE_RETIRO: Notas = {
  prueba: 'retiró la prueba',
  regalo: 'retiró el regalo',
};
export const COMO_SE_DIO: Notas = {
  prueba: 'dio de prueba',
  regalo: 'regaló',
};
export const fijo =
  (texto: string): Contar =>
  () =>
    texto;
