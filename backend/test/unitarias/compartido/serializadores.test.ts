import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  ignorarEnRegistro,
  rutaSinQuery,
  serializarPeticion,
  serializarRespuesta,
} from '../../../src/compartido/infraestructura/registro/serializadores';

const peticion = (url: string | undefined) =>
  ({
    id: 7,
    method: 'GET',
    url,
    headers: { authorization: 'Bearer x' },
  }) as unknown as IncomingMessage;

describe('serializadores de registro', () => {
  it('solo registra id, método y ruta sin query ni cabeceras', () => {
    const registro = serializarPeticion(peticion('/api/v1/reservas?token=secreto'));
    expect(registro).toEqual({ id: 7, metodo: 'GET', ruta: '/api/v1/reservas' });
    expect(JSON.stringify(registro)).not.toMatch(/secreto|Bearer/);
  });

  it('de la respuesta solo registra el estado', () => {
    expect(serializarRespuesta({ statusCode: 201 } as ServerResponse)).toEqual({ estado: 201 });
  });

  it('ignora solo las rutas exactas de salud', () => {
    expect(ignorarEnRegistro(peticion('/api/v1/salud'))).toBe(true);
    expect(ignorarEnRegistro(peticion('/api/v1/salud/vivo?x=1'))).toBe(true);
    expect(ignorarEnRegistro(peticion('/api/v1/salud/../../v1/oculto'))).toBe(false);
    expect(ignorarEnRegistro(peticion(undefined))).toBe(false);
  });

  it('rutaSinQuery tolera url vacía', () => {
    expect(rutaSinQuery(undefined)).toBe('');
  });
});
