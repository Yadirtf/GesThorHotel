import { exito, fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type {
  ErrorConversion,
  ServicioConversion,
} from '../aplicacion/puertos/servicio-conversion';

const esquemaConversion = z.object({
  'armador-abierto': z.number(),
  'armador-precio': z.number(),
  'armador-cuenta': z.number(),
  'armador-whatsapp': z.number(),
  'cuenta-creada': z.number(),
});

function traducir(error: ErrorHttp): ErrorConversion {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  if (error.estado === 401) return 'sin-sesion';
  return error.estado === 403 ? 'sin-permiso' : 'inesperado';
}

export const crearServicioConversionHttp = (cliente: ClienteHttp): ServicioConversion => ({
  sumar(paso) {
    // Al salir: el paso puede ser justo el toque que lleva a otra página.
    void cliente.enviar('/api/v1/conversion/pasos', { paso }, z.undefined(), {
      publica: true,
      alSalir: true,
    });
  },
  async consultar(dias) {
    const r = await cliente.obtener('/api/v1/consola/conversion', esquemaConversion, {
      consulta: { dias },
    });
    return r.ok ? exito(r.valor) : fallo(traducir(r.error));
  },
});
