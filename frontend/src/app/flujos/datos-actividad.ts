// Datos de ejemplo del registro de actividad (solo pruebas).
import { LUIS } from './datos-equipo';

const NADA = {
  referencia: null,
  variante: null,
  huespedId: null,
  roles: [],
  campos: [],
  cambios: [],
};
export const movimiento = (id: string, tipo: string, detalle: object = {}) => ({
  id,
  ocurridoEn: new Date().toISOString(),
  tipo,
  autor: { miembroId: LUIS, nombre: 'Luis Pérez' },
  sede: 'Centro',
  dispositivo: 'celular',
  detalle: { ...NADA, ...detalle },
});
export const PRECIO = movimiento('m1', 'tarifas.base-cambiada', {
  cambios: [{ campo: 'precio', de: 'Suite', antes: '180000.00', despues: '200000.00' }],
});
