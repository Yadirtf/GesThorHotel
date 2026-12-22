import { faseDeUso } from '../dominio/inactividad';
import type { Pestanas } from './puertos/pestanas';
import type { ServicioSesion } from './puertos/servicio-sesion';

/** Cerrar sin nadie enfrente (#203): lo que hace falta para que la sesión de quien se fue no vuelva a abrirse. */
export function crearCierre(servicio: ServicioSesion, pestanas: Pestanas) {
  /** Cierra en la API; mientras no lo confirme, queda anotado para no recuperar la sesión con esa cookie. */
  const cerrar = async () => {
    pestanas.fijarCierrePendiente(true);
    const r = await servicio.cerrar();
    if (r.ok) pestanas.fijarCierrePendiente(false);
    return r;
  };
  const abandonar = () => {
    // Primero la petición, que sale con la cookie; el token se olvida sin esperar la respuesta.
    void cerrar();
    servicio.olvidar();
    pestanas.avisarCierre();
  };

  /** La pestaña se cerró antes de los 15 minutos y alguien la abre después: no es quien la dejó. */
  const olvidada = () => {
    const uso = pestanas.ultimoUso();
    return uso !== null && faseDeUso(uso, Date.now()).tipo === 'agotada';
  };

  return { cerrar, abandonar, olvidada };
}
