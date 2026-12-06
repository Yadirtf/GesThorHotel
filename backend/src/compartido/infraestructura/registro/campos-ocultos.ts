/** Rutas de pino que se reemplazan por «[oculto]» antes de escribir el log. */
export const CAMPOS_OCULTOS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.headers["x-firma"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.clave',
  '*.token',
  '*.secreto',
] as const;
