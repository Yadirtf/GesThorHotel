import { z } from 'zod';

import { type Resultado, exito, fallo } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioPoliticas } from '../aplicacion/puertos/servicio-politicas';
import type { ErrorPoliticas, PoliticasVigentes } from '../dominio/politicas';

const RUTA = '/api/v1/politicas';

/** El cliente HTTP exige que coincida exactamente con el contrato generado. */
const esquemaPoliticas = z.object({
  horaEntrada: z.string(),
  horaSalida: z.string(),
  diasCancelacionGratis: z
    .union([z.literal(0), z.literal(1), z.literal(3), z.literal(7)])
    .nullable(),
  recibeNinos: z.boolean(),
  recibeMascotas: z.boolean(),
  version: z.number(),
});

const CAMPO = /^hora(?:Entrada|Salida)$/;

function traducir(error: ErrorHttp): ErrorPoliticas {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 409) return { tipo: 'version-vieja' };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const campos = Object.entries((analisis.success && analisis.data.campos) || {}).filter(
    ([campo]) => CAMPO.test(campo),
  );
  return campos.length > 0
    ? { tipo: 'datos', campos: Object.fromEntries(campos) }
    : { tipo: 'inesperado' };
}

async function convertir(
  respuesta: Promise<Resultado<PoliticasVigentes, ErrorHttp>>,
): Promise<Resultado<PoliticasVigentes, ErrorPoliticas>> {
  const r = await respuesta;
  return r.ok ? exito(r.valor) : fallo(traducir(r.error));
}

/** Adaptador HTTP de las políticas. La sede la pone el cliente en cada petición. */
export const crearServicioPoliticasHttp = (cliente: ClienteHttp): ServicioPoliticas => ({
  consultar: () => convertir(cliente.obtener(RUTA, esquemaPoliticas)),
  guardar: (politicas) => convertir(cliente.reemplazar(RUTA, politicas, esquemaPoliticas)),
});
