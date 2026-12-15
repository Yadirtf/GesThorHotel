import { z } from 'zod';

/** Rutas de la sesión en el contrato (backend/openapi.json). */
export const RUTAS_SESION = {
  entrar: '/api/v1/sesion',
  renovar: '/api/v1/sesion/renovar',
  cerrar: '/api/v1/sesion/cerrar',
  yo: '/api/v1/sesion/yo',
} as const;

/** SesionAbierta del contrato. El cliente HTTP exige que coincida exactamente. */
export const esquemaSesionAbierta = z.object({ tokenAcceso: z.string(), venceEn: z.string() });

/** PerfilSesion del contrato. */
export const esquemaPerfil = z.object({
  nombre: z.string(),
  correo: z.string(),
  empresaId: z.string(),
});

/** Cerrar sesión responde 204 sin cuerpo. */
export const esquemaSinCuerpo = z.undefined();
