import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioOferta } from '../aplicacion/puertos/servicio-oferta';
import {
  type ErrorConsola,
  type EstadoOferta,
  interpretar,
  type OfertaEscrita,
  ponerAlDia,
} from '../dominio/oferta-editable';

/** Las formas del contrato. El cliente HTTP exige que coincidan exactamente. */
const contenido = {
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
};
const esquemaConsola = z.object({
  borrador: z.object({ revision: z.number(), ...contenido }),
  publicada: z
    .object({ numero: z.number(), publicadaEn: z.string(), ...contenido, revision: z.number() })
    .nullable(),
});
const esquemaRevision = z.object({ revision: z.number() });
const esquemaPublicacion = z.object({ numero: z.number() });

/** Lo que la API explica en palabras de la persona: que otro plan se llama igual, que hay que esperar… */
const EXPLICADOS = [400, 403, 409, 429];

function traducir(error: ErrorHttp): ErrorConsola {
  if (error.tipo === 'red') return { tipo: 'sin-conexion' };
  if (error.tipo === 'tiempo-agotado') return { tipo: 'sin-respuesta' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 401) return { tipo: 'sin-sesion' };
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  if (!cuerpo.success || !EXPLICADOS.includes(error.estado)) return { tipo: 'inesperado' };
  const { codigo, mensaje } = cuerpo.data;
  if (codigo === 'consola.solo_operador') return { tipo: 'sin-permiso' };
  return codigo === 'oferta.borrador_cambio' ? { tipo: 'cambio' } : { tipo: 'rechazada', mensaje };
}

function aEstado({
  borrador,
  publicada,
}: z.output<typeof esquemaConsola>): Resultado<EstadoOferta, ErrorConsola> {
  const tal = interpretar(borrador);
  // Si el catálogo cambió, se abre al día para poder corregirlo: así lo pide la API antes de publicar.
  const editable = tal.ok ? tal : interpretar(ponerAlDia(borrador));
  if (!editable.ok) return fallo({ tipo: 'inesperado' });
  const vigente = publicada && interpretar(publicada);
  return exito({
    revision: borrador.revision,
    borrador: editable.valor,
    publicada: publicada && {
      oferta: vigente?.ok ? vigente.valor : null,
      publicadaEn: new Date(publicada.publicadaEn),
    },
  });
}

/** El contrato pide listas que se puedan cambiar. */
const aCuerpo = ({ planes, sueltos }: OfertaEscrita) => ({
  planes: planes.map((p) => ({ ...p, modulos: [...p.modulos] })),
  sueltos: [...sueltos],
});

const hecho = (r: Resultado<unknown, ErrorHttp>): Resultado<void, ErrorConsola> =>
  r.ok ? exito(undefined) : fallo(traducir(r.error));

export const crearServicioOfertaHttp = (cliente: ClienteHttp): ServicioOferta => ({
  async consultar() {
    const r = await cliente.obtener('/api/v1/consola/oferta', esquemaConsola);
    if (r.ok) return aEstado(r.valor);
    // Leer no deja nada a medias: se puede repetir sin cuidado.
    return fallo(r.error.tipo === 'tiempo-agotado' ? { tipo: 'sin-conexion' } : traducir(r.error));
  },
  guardar: async (revision, oferta) =>
    hecho(
      await cliente.reemplazar(
        '/api/v1/consola/oferta/borrador',
        { revision, ...aCuerpo(oferta) },
        esquemaRevision,
      ),
    ),
  publicar: async (revision) =>
    hecho(
      await cliente.enviar(
        '/api/v1/consola/oferta/publicaciones',
        { revision },
        esquemaPublicacion,
      ),
    ),
});
