import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@/compartido/dominio/resultado';

import { erroresEstadoServicio } from '../dominio/error-estado-servicio';
import type { EstadoServicio } from '../dominio/estado-servicio';
import { crearConsultarEstadoServicio } from './consultar-estado-servicio';
import type { RepositorioEstadoServicio } from './puertos/repositorio-estado-servicio';

const estado: EstadoServicio = {
  estado: 'ok',
  version: '1.2.3',
  fecha: new Date('2026-12-06T12:00:00Z'),
  dependencias: [{ nombre: 'base-de-datos', estado: 'caido' }],
};

/** Doble del puerto: devuelve siempre la respuesta indicada y cuenta las llamadas. */
function crearRepositorioDoble(
  respuesta: Awaited<ReturnType<RepositorioEstadoServicio['obtener']>>,
) {
  const doble = {
    llamadas: 0,
    obtener() {
      doble.llamadas += 1;
      return Promise.resolve(respuesta);
    },
  };
  return doble;
}

describe('consultarEstadoServicio', () => {
  it('devuelve el estado junto con su resumen', async () => {
    const repositorio = crearRepositorioDoble(exito(estado));

    const resultado = await crearConsultarEstadoServicio(repositorio)();

    expect(repositorio.llamadas).toBe(1);
    expect(resultado).toEqual(
      exito({
        estado,
        resumen: {
          nivel: 'degradado',
          dependenciasCaidas: ['base-de-datos'],
          dependenciasSinConfigurar: [],
        },
      }),
    );
  });

  it('propaga el error del repositorio sin transformarlo', async () => {
    const error = erroresEstadoServicio.inalcanzable();

    const resultado = await crearConsultarEstadoServicio(crearRepositorioDoble(fallo(error)))();

    expect(resultado).toEqual(fallo(error));
  });
});
