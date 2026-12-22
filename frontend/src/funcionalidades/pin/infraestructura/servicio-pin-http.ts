import { exito, fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioPin } from '../aplicacion/puertos/servicio-pin';
import type { ErrorMiPin } from '../dominio/mi-pin';

const RUTA = '/api/v1/cuenta/pin';
/** MiPin del contrato. */
const esquemaMiPin = z.object({ activo: z.boolean(), disponible: z.boolean() });

export function crearServicioPinHttp(cliente: ClienteHttp): ServicioPin {
  return {
    async estado() {
      const r = await cliente.obtener(RUTA, esquemaMiPin);
      return r.ok ? r : fallo(traducirErrorPin(r.error));
    },
    async definir(pin, contrasena) {
      const r = await cliente.reemplazar(RUTA, { pin, contrasena }, z.undefined());
      return r.ok ? exito(undefined) : fallo(traducirErrorPin(r.error));
    },
    async quitar() {
      const r = await cliente.eliminar(RUTA);
      return r.ok ? exito(undefined) : fallo(traducirErrorPin(r.error));
    },
  };
}

function traducirErrorPin(error: ErrorHttp): ErrorMiPin {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  if (!analisis.success) return { tipo: 'inesperado' };
  const { codigo, mensaje } = analisis.data;
  switch (codigo) {
    case 'pin.invalido':
      return { tipo: 'campos', campos: { pin: mensaje } };
    case 'pin.contrasena_invalida':
      return { tipo: 'campos', campos: { contrasena: mensaje } };
    case 'pin.espera':
    case 'pin.no_disponible':
    case 'servicio.saturado':
      return { tipo: 'rechazado', mensaje };
    default:
      return { tipo: 'inesperado' };
  }
}
