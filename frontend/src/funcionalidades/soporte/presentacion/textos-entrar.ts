import type { ErrorEntrar } from '../dominio/visita';

/** Ya no hay nada que mandar desde el diálogo. */
export const esTerminal = (error: ErrorEntrar): boolean =>
  error.tipo === 'inexistente' || error.tipo === 'sin-permiso';

/** El código se gastó o pudo gastarse: el de la app solo sirve una vez. */
export const gastaElCodigo = (error: ErrorEntrar): boolean =>
  error.tipo === 'identidad' || error.tipo === 'sin-conexion';

/** null: se dice en el campo del motivo. */
export function avisoDeEntrar(
  error: ErrorEntrar,
): { readonly titulo: string; readonly detalle: string } | null {
  switch (error.tipo) {
    case 'motivo':
      return null;
    case 'identidad':
      return {
        titulo: 'La contraseña o el código no coinciden',
        detalle:
          'Revisa tu contraseña con «Mostrar» y escribe el código que muestra tu app ahora mismo (cambia cada 30 segundos).',
      };
    case 'bloqueada':
      return { titulo: 'Espera un momento', detalle: error.mensaje };
    case 'tope':
      return {
        titulo: 'Llegaste al tope de 10 intentos por hora',
        detalle: 'Vuelve a intentarlo más tarde.',
      };
    case 'sin-conexion':
      return {
        titulo: 'No sabemos si alcanzó a abrirse',
        detalle:
          'Revisa tu internet, espera el código siguiente de tu app y vuelve a intentarlo. Si se abrió, el nuevo lo reemplaza.',
      };
    case 'no-disponible':
      return {
        titulo: 'La verificación no está disponible ahora',
        detalle: 'Intenta más tarde.',
      };
    case 'inexistente':
      return {
        titulo: 'Este cliente no existe',
        detalle: 'Vuelve a la lista y elígelo de ahí.',
      };
    case 'sin-permiso':
      return {
        titulo: 'Desde aquí no puedes entrar',
        detalle: 'Entra a tu cuenta con contraseña y código, en un equipo que no sea compartido.',
      };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento.',
      };
  }
}
