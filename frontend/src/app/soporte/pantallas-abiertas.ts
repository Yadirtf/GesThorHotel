/**
 * Las pantallas del hotel que se abren dando soporte (#118): solo leen, y de rutas de la API que llevan
 * `@PermitidoASoporte()`. Una pantalla nueva empieza cerrada; pantallas-abiertas.test.ts obliga a decidirlo.
 */
const ABIERTAS = new Set([
  '/',
  '/sede',
  '/llegadas',
  '/calendario',
  '/reservas/',
  '/reservas/$reservaId/cuenta',
  '/reservas/grupos/$grupoId/',
  '/caja/',
  '/cierre-dia',
  '/limpieza/',
  '/limpieza/repartir',
  '/habitaciones/',
  '/tarifas/',
  '/politicas',
  '/sedes/',
  '/informes/',
  '/informes/caja/',
  '/informes/caja/$turnoId',
]);
/** Sirve para crear, salvo cuando muestra cómo quedó una lista ya enviada. */
const IMPORTAR = '/habitaciones/importar';

export const seAbreASoporte = (idDeRuta: string, conImportacion = false): boolean =>
  ABIERTAS.has(idDeRuta) || (idDeRuta === IMPORTAR && conImportacion);

export const esDeLaConsola = (idDeRuta: string): boolean => idDeRuta.startsWith('/consola/');
