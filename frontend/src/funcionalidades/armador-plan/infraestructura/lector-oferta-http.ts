import { fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { LectorOferta } from '../aplicacion/puertos/lector-oferta';
import { type ErrorOferta, interpretarOferta } from '../dominio/oferta-vigente';

/** Oferta del contrato. El cliente HTTP exige que coincida exactamente. */
const esquemaOferta = z.object({
  numero: z.number(),
  publicadaEn: z.string(),
  planes: z.array(
    z.object({
      planId: z.string(),
      nombre: z.string(),
      frase: z.string(),
      precioHabitacion: z.string(),
      minimoSede: z.string(),
      modulos: z.array(z.string()),
      recomendado: z.boolean(),
    }),
  ),
  sueltos: z.array(z.object({ modulo: z.string(), precio: z.string() })),
});

function traducir(error: ErrorHttp): ErrorOferta {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  return error.tipo === 'respuesta' && error.estado === 404 ? 'sin-publicar' : 'inesperado';
}

export const crearLectorOfertaHttp = (cliente: ClienteHttp): LectorOferta => ({
  async vigente() {
    const respuesta = await cliente.obtener('/api/v1/oferta', esquemaOferta);
    return respuesta.ok ? interpretarOferta(respuesta.valor) : fallo(traducir(respuesta.error));
  },
});
