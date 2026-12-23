import type { ErrorTarifas } from '../dominio/tarifas';

export function mensajeErrorTarifas(error: ErrorTarifas): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'sin-permiso':
      return {
        titulo: 'Los precios los define el administrador',
        detalle: 'Si hay uno por corregir, pídeselo.',
      };
    case 'no-encontrado':
      return {
        titulo: 'Esa temporada ya no existe',
        detalle: 'Alguien la eliminó hace un momento.',
      };
    case 'plan-no-encontrado':
      return {
        titulo: 'Ese plan ya no está activo',
        detalle: 'Alguien lo archivó hace un momento.',
      };
    case 'rechazado':
      return { titulo: 'No se pudo hacer ese cambio', detalle: error.mensaje };
    case 'datos':
      return { titulo: 'Revisa lo que escribiste', detalle: 'Hay datos marcados más abajo.' };
    case 'sin-conexion':
      return { titulo: 'No hay conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento. Si sigue pasando, escríbenos a soporte.',
      };
  }
}
