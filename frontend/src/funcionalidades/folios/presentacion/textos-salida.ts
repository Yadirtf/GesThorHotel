import type { ErrorAnotar } from '../dominio/folio';
import type { ErrorDeSalida, MotivoDeReabrir } from '../dominio/salida';
import type { TextoAviso } from './textos-anotar';

export const TEXTO_MOTIVO_REABRIR: Readonly<Record<MotivoDeReabrir, string>> = {
  'reserva-equivocada': 'Era otra reserva',
  'sigue-alojado': 'El huésped sigue alojado',
  'falta-un-consumo': 'Faltó un consumo',
};

/** La app no sabe si ya la hicieron: solo puede recordarlo. */
export const SI_YA_SE_FACTURO =
  'Si ya se hizo la factura, esto no la anula. No hagas otra sin revisar esa primero.';

export const DUDA_DE_SALIDA: Readonly<Record<'salir' | 'antes' | 'reabrir', TextoAviso>> = {
  salir: {
    titulo: 'No sabemos si quedó el check-out',
    detalle: 'No lo des por hecho todavía. Reintentar no lo hace dos veces.',
  },
  antes: {
    titulo: 'No sabemos si quedó anotado que se va hoy',
    detalle: 'No cobres ni devuelvas todavía. Reintentar no quita más noches.',
  },
  reabrir: {
    titulo: 'No sabemos si se deshizo el check-out',
    detalle: 'No lo des por hecho todavía. Reintentar no lo deshace dos veces.',
  },
};

/** Los que decide la API al hacer o deshacer un check-out, o al cambiar una cuenta que ya lo tiene. */
export const DE_SALIDA: Readonly<Record<ErrorDeSalida, TextoAviso>> = {
  'salida-sin-llegada': {
    titulo: 'Falta el check-in',
    detalle: 'Regístralo y vuelve al check-out.',
  },
  'salida-otro-dia': {
    titulo: 'Hoy no es su día de salida',
    detalle: 'El check-out se hace desde ese día.',
  },
  'salida-debe': { titulo: 'Falta dinero por pagar', detalle: 'No se hizo el check-out.' },
  'salida-a-favor': {
    titulo: 'Hay dinero a favor del huésped',
    detalle: 'Devuélvelo antes del check-out.',
  },
  'salida-ya-hecha': {
    titulo: 'Otra persona ya hizo este check-out',
    detalle: 'Abajo ves cómo quedó.',
  },
  'salida-deshecha': {
    titulo: 'Ese check-out se deshizo',
    detalle: 'Si el huésped ya se fue, vuelve a hacerlo.',
  },
  'salida-id-en-uso': { titulo: 'No quedó el check-out', detalle: 'Vuelve a intentarlo.' },
  'salida-no-esta': {
    titulo: 'Este check-out ya no está',
    detalle: 'Alguien lo cambió. En la cuenta ves cómo quedó.',
  },
  'salida-plazo': {
    titulo: 'Ya pasó el tiempo para deshacerlo',
    detalle: 'Recepción tiene una hora; el dueño o el administrador, hasta el día siguiente.',
  },
  'salida-habitacion-ocupada': {
    titulo: 'Otra persona ya está en esa habitación',
    detalle: 'El check-out queda como está.',
  },
  'salida-nada-por-quitar': {
    titulo: 'Ya no hay noches por quitar',
    detalle: 'Vuelve a la cuenta y mira cómo quedó.',
  },
  'salida-cambio': {
    titulo: 'La cuenta cambió',
    detalle: 'No se quitó nada. Revisa cómo queda antes de seguir.',
  },
  'estadia-cerrada': {
    titulo: 'Ya se hizo el check-out',
    detalle: 'No se cambió nada. Si fue un error, deshazlo en la cuenta.',
  },
};

type Cambia = Partial<Readonly<Record<ErrorAnotar, TextoAviso>>>;
export const AL_SALIR: Cambia = {
  'sin-conexion': {
    titulo: 'No quedó el check-out',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'No quedó el check-out', detalle: 'Vuelve a intentarlo en un momento.' },
  datos: { titulo: 'No quedó el check-out', detalle: 'Vuelve a intentarlo.' },
  'pide-contrasena': {
    titulo: 'Para este check-out, entra con tu contraseña',
    detalle: 'Con PIN solo se hace el día de salida.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para hacer el check-out',
    detalle: 'Pídele al dueño que revise tu rol.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esta reserva',
    detalle: 'Ya no está en esta sede. No se hizo el check-out.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'No se hizo el check-out. Espera un minuto y vuelve a intentarlo.',
  },
};
const SIGUEN = 'No se quitó ninguna noche.';
export const AL_SALIR_ANTES: Cambia = {
  'sin-conexion': {
    titulo: 'No se quitaron las noches',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: {
    titulo: 'No se quitaron las noches',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
  datos: { titulo: 'No se quitaron las noches', detalle: 'Vuelve a intentarlo.' },
  'deshacer-traslado': {
    titulo: 'Esta cuenta ya la debe una empresa',
    detalle: `${SIGUEN} Primero hay que deshacer ese paso; lo hace el dueño o el administrador.`,
  },
  'pide-contrasena': {
    titulo: 'Para anotar que se va hoy, entra con tu contraseña',
    detalle: SIGUEN,
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para esto',
    detalle: `${SIGUEN} Pídele al dueño que revise tu rol.`,
  },
  'no-encontrada': { titulo: 'No encontramos esta reserva', detalle: SIGUEN },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: `${SIGUEN} Espera un minuto y vuelve a intentarlo.`,
  },
};
const NADA = 'No se deshizo nada.';
export const AL_REABRIR: Cambia = {
  'sin-conexion': { titulo: 'No se deshizo', detalle: 'Revisa tu internet e inténtalo de nuevo.' },
  inesperado: { titulo: 'No se deshizo', detalle: 'Vuelve a intentarlo en un momento.' },
  datos: { titulo: 'No se deshizo', detalle: 'Vuelve a elegir por qué.' },
  'pide-contrasena': {
    titulo: 'Para deshacer el check-out, entra con tu contraseña',
    detalle: NADA,
  },
  'sin-permiso': {
    titulo: 'No puedes deshacerlo',
    detalle: `${NADA} Pídeselo al dueño o al administrador.`,
  },
  'no-encontrada': { titulo: 'No encontramos esta reserva', detalle: NADA },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: `${NADA} Espera un minuto y vuelve a intentarlo.`,
  },
};
