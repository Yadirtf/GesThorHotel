import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import type { Pasarela } from '../aplicacion/puertos/pasarela';
import { type LlavesPasarela, leerLlaves } from './llaves-pasarela';
import { PasarelaWompi } from './pasarela-wompi';

/**
 * Wompi con las llaves del entorno, o null (pago cerrado) si no hay ninguna. Con llaves a medias o que no son de
 * prueba también queda cerrado, y avisa cuáles: un error al escribirlas no debe tumbar la API.
 */
export function crearPasarela(
  escritas: LlavesPasarela,
  reportador: ReportadorErrores,
): Pasarela | null {
  if (Object.values(escritas).every((llave) => llave === '')) return null;
  const leidas = leerLlaves(escritas);
  if ('llaves' in leidas) return new PasarelaWompi(leidas.llaves);
  reportador.reportarAlerta('El pago del plan quedó cerrado: revisa las llaves de Wompi', {
    malas: leidas.malas.join(', '),
  });
  return null;
}
