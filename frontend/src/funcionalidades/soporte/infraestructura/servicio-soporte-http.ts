import { exito, fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioSoporte } from '../aplicacion/puertos/servicio-soporte';
import type { ErrorEntrar } from '../dominio/visita';

const esquemaVisita = z.object({
  accesoId: z.string(),
  tokenAcceso: z.string(),
  venceEn: z.string(),
  hotel: z.string(),
});

const POR_CODIGO: Readonly<Record<string, ErrorEntrar>> = {
  'cuenta.reautenticacion_invalida': { tipo: 'identidad' },
  'solicitud.limite_cuenta': { tipo: 'tope' },
  'soporte.motivo_invalido': { tipo: 'motivo' },
  'consola.hotel_inexistente': { tipo: 'inexistente' },
  'consola.solo_operador': { tipo: 'sin-permiso' },
};

function traducir(error: ErrorHttp): ErrorEntrar {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const { data } = esquemaErrorApi.safeParse(error.cuerpo);
  const conocido = data?.codigo === undefined ? undefined : POR_CODIGO[data.codigo];
  if (conocido) return conocido;
  // El cuerpo inválido trae el campo y no un código propio.
  if (error.estado === 400 && data?.campos?.motivo) return { tipo: 'motivo' };
  if (error.estado === 429) {
    return { tipo: 'bloqueada', mensaje: data?.mensaje ?? 'Espera un minuto y vuelve a intentar.' };
  }
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  if (error.estado === 503) return { tipo: 'no-disponible' };
  return { tipo: 'inesperado' };
}

export const crearServicioSoporteHttp = (cliente: ClienteHttp): ServicioSoporte => ({
  async entrar({ hotelId, motivo, identidad: { contrasena, codigo } }) {
    const cuerpo = { hotelId, motivo, contrasena };
    const r = await cliente.enviar(
      '/api/v1/consola/soporte',
      codigo.tipo === 'app'
        ? { ...cuerpo, codigo: codigo.codigo }
        : { ...cuerpo, codigoRecuperacion: codigo.codigo },
      esquemaVisita,
    );
    if (!r.ok) return fallo(traducir(r.error));
    const { accesoId, tokenAcceso: token, hotel } = r.valor;
    return exito({ accesoId, token, hotel });
  },
  async cerrar(accesoId) {
    const r = await cliente.enviar('/api/v1/consola/soporte/cierre', { accesoId }, z.undefined());
    if (r.ok) return 'cerrado';
    return traducir(r.error).tipo === 'sin-conexion' ? 'sin-red' : 'sin-saber';
  },
});
