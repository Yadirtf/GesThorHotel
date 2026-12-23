/**
 * A dónde volver tras elegir sede. Solo rutas propias conocidas: un `?volver=` armado por un tercero
 * (//otro.sitio, javascript:, /\otro) nunca saca a la persona de la app.
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const EQUIPO = `equipo(?:/invitar|/dispositivos|/${UUID})?`;
const SEDES = `sedes(?:/nueva|/${UUID})?`;
const HABITACIONES = `habitaciones(?:/agregar|/importar|/tipos/nuevo|/tipos/${UUID})?`;
const TARIFAS = `tarifas(?:/precios|/temporadas/nueva|/temporadas/${UUID}|/planes/nuevo|/planes/${UUID})?`;
const HUESPEDES = `huespedes(?:/nuevo|/autorizacion|/${UUID}(?:/corregir)?)?`;
const RESERVAS = 'reservas(?:/nueva)?';
const DESTINOS = new RegExp(
  `^/(?:${EQUIPO}|${SEDES}|${HABITACIONES}|${TARIFAS}|${HUESPEDES}|${RESERVAS}|limpieza|politicas|actividad)?$`,
);

export type Destino =
  | '/'
  | `/equipo${string}`
  | `/sedes${string}`
  | `/habitaciones${string}`
  | `/tarifas${string}`
  | `/huespedes${string}`
  | `/reservas${string}`
  | '/limpieza'
  | '/politicas'
  | '/actividad';

export function destinoSeguro(valor: unknown): Destino {
  return typeof valor === 'string' && valor.length <= 70 && DESTINOS.test(valor)
    ? (valor as Destino)
    : '/';
}

export function leerVolver(busqueda: Record<string, unknown>): { volver?: Destino } {
  const destino = destinoSeguro(busqueda.volver);
  return destino === '/' ? {} : { volver: destino };
}
