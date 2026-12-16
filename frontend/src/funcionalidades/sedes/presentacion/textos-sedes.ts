import type { ErrorSedes, Sede } from '../dominio/sede';

export function mensajeErrorSedes(error: ErrorSedes): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'sin-permiso':
      return {
        titulo: 'Las sedes las gestiona un dueño del hotel',
        detalle: 'Si necesitas una sede nueva o cambiar sus datos, pídeselo al dueño.',
      };
    case 'no-encontrada':
      return {
        titulo: 'Esa sede no existe en tu hotel',
        detalle: 'Vuelve a la lista de sedes.',
      };
    case 'rechazado':
      return { titulo: 'No se pudo hacer ese cambio', detalle: error.mensaje };
    case 'datos':
      return {
        titulo: 'Revisa lo que escribiste',
        detalle: 'Hay datos marcados en el formulario.',
      };
    case 'sin-conexion':
      return {
        titulo: 'No hay conexión',
        detalle: 'Revisa tu internet y vuelve a intentarlo. No se perdió nada de lo escrito.',
      };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento. Si sigue pasando, escríbenos a soporte.',
      };
  }
}

/** La línea del municipio en la lista: si falta, se dice qué hacer. */
export const textoMunicipio = (sede: Sede): string =>
  sede.municipio ? sede.municipio.nombre : 'Falta elegir el municipio';

export const textoRnt = (sede: Sede): string =>
  sede.rnt ? `RNT ${sede.rnt}` : 'RNT: aún no registrado';
