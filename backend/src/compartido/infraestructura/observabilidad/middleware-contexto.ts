import type { NextFunction, Request, Response } from 'express';
import type { VigilarTasaErrores } from '../../aplicacion/observabilidad/vigilar-tasa-errores';
import { dispositivoDe } from '../../dominio/dispositivo';
import { ejecutarConContexto } from './contexto-peticion';
import { CABECERA_ID_PETICION, idCliente, nuevoIdPeticion } from './id-peticion';

/**
 * Primer middleware de la API: asigna el id de petición del servidor (también en la respuesta, para que
 * el hotel lo pueda dictar a soporte), abre el contexto de logs y cuenta el estado final.
 */
export function crearMiddlewareContexto(vigilante: VigilarTasaErrores) {
  return (peticion: Request, respuesta: Response, siguiente: NextFunction): void => {
    const idPeticion = nuevoIdPeticion();
    const delCliente = idCliente(peticion.headers[CABECERA_ID_PETICION]);
    const dispositivo = dispositivoDe(peticion.headers['user-agent']);
    peticion.id = idPeticion;
    respuesta.setHeader(CABECERA_ID_PETICION, idPeticion);
    respuesta.once('finish', () => {
      vigilante.registrar(respuesta.statusCode);
    });
    ejecutarConContexto(
      {
        idPeticion,
        ...(delCliente ? { idCliente: delCliente } : {}),
        ...(dispositivo ? { dispositivo } : {}),
      },
      siguiente,
    );
  };
}
