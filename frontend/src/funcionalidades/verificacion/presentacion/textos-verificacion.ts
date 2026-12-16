import type { ErrorVerificacion } from '../dominio/verificacion';

export interface TextoAviso {
  readonly titulo: string;
  readonly detalle: string;
}

const intentaDeNuevo = 'Intenta de nuevo en unos segundos. Si sigue pasando, escríbenos.';

/** Qué decir cuando algo de la verificación no salió (#176). Nunca dice si falló la contraseña o el código. */
export function avisoVerificacion(error: ErrorVerificacion): TextoAviso {
  switch (error.tipo) {
    case 'identidad':
      return {
        titulo: 'La contraseña o el código no coinciden',
        detalle:
          'Revisa tu contraseña con «Mostrar» y escribe el código que muestra tu app ahora mismo (cambia cada 30 segundos).',
      };
    case 'sin-verificacion':
      return {
        titulo: 'No usas la verificación en dos pasos',
        detalle: 'Tu rol no la pide todavía: entras solo con tu contraseña.',
      };
    case 'bloqueada':
      return { titulo: 'Espera un momento', detalle: error.mensaje };
    case 'codigo-invalido':
      return {
        titulo: 'El código no coincide',
        detalle:
          'Escribe el que muestra la app de tu celular nuevo bajo GesThor. Revisa que la hora del celular esté en automático.',
      };
    case 'cambio-vencido':
      return {
        titulo: 'Empieza de nuevo el cambio',
        detalle:
          'Pasó demasiado tiempo o hubo muchos intentos. Tu celular anterior sigue funcionando: vuelve a empezar el cambio.',
      };
    case 'rechazado':
      return { titulo: 'No se pudo hacer', detalle: error.mensaje };
    case 'sin-permiso':
      return {
        titulo: 'No tienes permiso para esto',
        detalle: 'Solo un dueño del hotel puede hacerlo.',
      };
    case 'no-disponible':
      return {
        titulo: 'La verificación no está disponible ahora',
        detalle: 'Estamos ajustando la configuración. Intenta más tarde.',
      };
    case 'sin-conexion':
      return {
        titulo: 'No hay conexión',
        detalle: 'Revisa tu internet e intenta de nuevo. Lo que escribiste sigue aquí.',
      };
    case 'inesperado':
      return { titulo: 'Algo salió mal', detalle: intentaDeNuevo };
  }
}
