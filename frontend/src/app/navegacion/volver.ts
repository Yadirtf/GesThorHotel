/**
 * A dónde volver tras elegir sede. Solo rutas propias conocidas: un `?volver=` armado por un tercero
 * (//otro.sitio, javascript:, /\otro) nunca saca a la persona de la app.
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const DESTINOS = new RegExp(`^/(?:equipo(?:/invitar|/${UUID})?|sedes(?:/nueva|/${UUID})?)?$`);

export type Destino = '/' | `/equipo${string}` | `/sedes${string}`;

export function destinoSeguro(valor: unknown): Destino {
  return typeof valor === 'string' && valor.length <= 60 && DESTINOS.test(valor)
    ? (valor as Destino)
    : '/';
}

export function leerVolver(busqueda: Record<string, unknown>): { volver?: Destino } {
  const destino = destinoSeguro(busqueda.volver);
  return destino === '/' ? {} : { volver: destino };
}
