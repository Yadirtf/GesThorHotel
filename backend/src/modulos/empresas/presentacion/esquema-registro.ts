import { z } from 'zod';
import { LARGO_MAXIMO_TOKEN } from '../../../compartido/aplicacion/puertos/verificador-humano';
import { MAXIMO_CONTRASENA } from '../../identidad';
import type { SolicitudRegistro } from '../aplicacion/registrar-empresa';
import { MAXIMO_HABITACIONES_SEDE } from '../dominio/solicitud-registro';

// Solo forma y tamaños: las reglas (DV del NIT, contraseña común…) son del dominio y de identidad.
const texto = (maximo: number, mensaje: string) =>
  z.string({ error: mensaje }).max(maximo, { error: mensaje });

/**
 * Cuerpo de POST /api/v1/empresas/registro. Contrato con el frontend (openapi.json). Sin `.meta({ id })`:
 * el cuerpo se documenta en línea y un id lo convertiría en una referencia que el contrato no resuelve.
 */
export const esquemaSolicitudRegistro = z.strictObject({
  empresa: z.strictObject({
    nit: texto(30, 'Escribe el NIT, con o sin dígito de verificación'),
    razonSocial: texto(200, 'Escribe la razón social como aparece en el RUT'),
  }),
  sede: z.strictObject({
    nombre: texto(120, 'Escribe el nombre del hotel'),
    ciudad: texto(80, 'Escribe la ciudad o municipio'),
    habitaciones: z
      .int({ error: 'Escribe cuántas habitaciones tiene' })
      .min(1, { error: 'Debe tener al menos 1 habitación' })
      .max(MAXIMO_HABITACIONES_SEDE, {
        error: `Máximo ${MAXIMO_HABITACIONES_SEDE} habitaciones`,
      }),
  }),
  dueno: z.strictObject({
    nombre: texto(120, 'Escribe tu nombre'),
    correo: texto(254, 'Escribe un correo válido'),
    contrasena: texto(MAXIMO_CONTRASENA * 4, `Usa como máximo ${MAXIMO_CONTRASENA} caracteres`),
  }),
  /** Token de Cloudflare Turnstile (#153). Sin Turnstile configurado (fuera de producción) puede faltar. */
  verificacionHumana: texto(LARGO_MAXIMO_TOKEN, 'Resuelve la verificación').optional(),
});

export type CuerpoSolicitudRegistro = z.output<typeof esquemaSolicitudRegistro>;

export const esquemaRegistroCreado = z
  .object({ empresaId: z.uuid(), sedeId: z.uuid() })
  .meta({ id: 'RegistroEmpresaCreado' });

export type RespuestaRegistroCreado = z.output<typeof esquemaRegistroCreado>;

export const aSolicitudRegistro = (
  cuerpo: CuerpoSolicitudRegistro,
  ip: string,
): SolicitudRegistro => ({
  empresa: {
    nit: cuerpo.empresa.nit,
    razonSocial: cuerpo.empresa.razonSocial,
    nombreSede: cuerpo.sede.nombre,
    ciudad: cuerpo.sede.ciudad,
    habitaciones: cuerpo.sede.habitaciones,
  },
  dueno: cuerpo.dueno,
  verificacion: { token: cuerpo.verificacionHumana ?? null, ip },
});
