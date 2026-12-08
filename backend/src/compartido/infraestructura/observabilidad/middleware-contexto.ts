import type { NextFunction, Request, Response } from 'express';
import type { VigilarTasaErrores } from '../../aplicacion/observabilidad/vigilar-tasa-errores';
import { ejecutarConContexto } from './contexto-peticion';
import { CABECERA_ID_PETICION, obtenerIdPeticion } from './id-peticion';

/**
 * Primer middleware de la API: asigna el id de petición (también en la respuesta, para que
 * el hotel lo pueda dictar a soporte), abre el contexto de logs y cuenta el estado final.
 */
export function crearMiddlewareContexto(vigilante: VigilarTasaErrores) {
  return (peticion: Request, respuesta: Response, siguiente: NextFunction): void => {
    const idPeticion = obtenerIdPeticion(peticion.headers[CABECERA_ID_PETICION]);
    peticion.id = idPeticion;
    respuesta.setHeader(CABECERA_ID_PETICION, idPeticion);
    respuesta.once('finish', () => {
      vigilante.registrar(respuesta.statusCode);
    });
    ejecutarConContexto({ idPeticion }, siguiente);
  };
}
