import type { ErrorSesion } from '../dominio/sesion';

export interface TextoAviso {
  readonly titulo: string;
  readonly detalle: string;
}

/** Bajo la casilla mientras se resuelve: el intento sale solo, no hay que volver a pulsar. */
export const TEXTO_ESPERANDO_RETO =
  'Entrarás en cuanto termine la verificación. Si te pide algo, síguelo.';

const intentaDeNuevo = 'Intenta de nuevo en unos segundos. Si sigue pasando, escríbenos.';

/** Dónde se escribió el código: cambia qué conviene revisar si no coincide. */
export type ContextoCodigo = 'app' | 'recuperacion' | 'inscribir';

const CODIGO_NO_COINCIDE: Record<ContextoCodigo, string> = {
  app: 'Escribe el que muestra tu app ahora mismo: cambia cada 30 segundos. Si no tienes tu celular, usa un código de recuperación.',
  recuperacion:
    'Revisa que lo copiaste completo (16 letras y números). Cada código sirve una sola vez: si ya lo usaste, prueba con otro.',
  inscribir:
    'Escribe el código que aparece en tu app bajo GesThor. Si ya habías agregado GesThor antes, bórralo y escanea este código. Revisa que la hora de tu celular esté en automático.',
};

/** Ya se sabe quién es (entró con PIN): solo pudo fallar la contraseña. */
export function avisoDeLaMisma(error: ErrorSesion): TextoAviso | undefined {
  return error.tipo === 'credenciales'
    ? {
        titulo: 'La contraseña no coincide',
        detalle: 'Escríbela de nuevo. Con el botón «Mostrar» ves lo que escribiste.',
      }
    : undefined;
}

/** Qué decir cuando no se pudo entrar. Nunca dice si el correo o el usuario existen. */
export function avisoEntrada(error: ErrorSesion, contexto: ContextoCodigo = 'app'): TextoAviso {
  switch (error.tipo) {
    case 'credenciales':
      return {
        titulo: 'El usuario o la contraseña no coinciden',
        detalle:
          'Revisa el correo o el usuario que te dieron (por ejemplo ana.centro). Con el botón «Mostrar» ves la contraseña que escribiste.',
      };
    case 'codigo-invalido':
      return { titulo: 'El código no coincide', detalle: CODIGO_NO_COINCIDE[contexto] };
    case 'pin-incorrecto':
      return {
        titulo: 'El PIN no coincide',
        detalle:
          'Escríbelo de nuevo. Si lo olvidaste, entra con tu contraseña y cámbialo en Tu cuenta.',
      };
    case 'pide-contrasena':
      return { titulo: 'Entra con tu contraseña', detalle: error.mensaje };
    case 'desafio-vencido':
      return {
        titulo: 'Vuelve a escribir tu contraseña',
        detalle:
          'Pasó demasiado tiempo o hubo muchos intentos con este código. Es por tu seguridad.',
      };
    case 'bloqueada':
      return { titulo: 'Espera un momento', detalle: error.mensaje };
    case 'sin-acceso':
      return { titulo: 'No puedes entrar con esta cuenta', detalle: error.mensaje };
    case 'elegir-empresa':
      return {
        titulo: 'Tu cuenta está en varios hoteles',
        detalle: 'Muy pronto podrás elegir aquí con cuál entrar. Mientras tanto, escríbenos.',
      };
    case 'verificacion':
      return {
        titulo: 'Confirma que no eres un robot',
        detalle:
          'Hubo muchos intentos con esta cuenta. Completa la verificación de seguridad de abajo y entrarás enseguida.',
      };
    case 'saturado':
      return {
        titulo: 'Hay mucha gente entrando ahora mismo',
        detalle: 'Espera unos segundos y vuelve a intentarlo. Lo que escribiste sigue aquí.',
      };
    case 'no-disponible':
      return {
        titulo: 'El inicio de sesión no está disponible ahora',
        detalle: 'Lo estamos terminando de configurar. Intenta más tarde.',
      };
    case 'sin-conexion':
      return {
        titulo: 'No hay conexión',
        detalle: 'Revisa tu internet e intenta de nuevo. Lo que escribiste sigue aquí.',
      };
    case 'reintentar':
    case 'terminada':
    case 'inesperado':
      return { titulo: 'No pudimos abrir tu sesión', detalle: intentaDeNuevo };
  }
}
