/**
 * A dónde volver tras elegir sede o entrar. Solo rutas propias conocidas: un `?volver=` armado por un tercero
 * (//otro.sitio, javascript:, /\otro) nunca saca a la persona de la app.
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const EQUIPO = `equipo(?:/invitar|/dispositivos|/${UUID})?`;
const SEDES = `sedes(?:/nueva|/${UUID})?`;
const HABITACIONES = `habitaciones(?:/agregar|/importar|/tipos/nuevo|/tipos/${UUID})?`;
const TARIFAS = `tarifas(?:/precios|/temporadas/nueva|/temporadas/${UUID}|/planes/nuevo|/planes/${UUID})?`;
const HUESPEDES = `huespedes(?:/nuevo|/autorizacion|/${UUID}(?:/corregir)?)?`;
const RESERVAS = `reservas(?:/nueva|/recibir|/${UUID}/(?:cuenta|check-in|habitacion)|/grupos/nuevo|/grupos/${UUID}(?:/agregar)?)?`;
const EMPRESAS = `empresas(?:/nueva|/${UUID}(?:/convenio|/cuenta)?)?`;
const CAJA = `caja(?:/${UUID}/cerrar)?`;
const INFORMES = `informes(?:/caja(?:/${UUID})?)?`;
/** Con la transacción que agrega Wompi al volver: sin ella no se sabe qué pago mirar. */
const PAGAR = `pagar/${UUID}(?:\\?id=[\\w-]{1,64})?`;
/** El armador con su plan: planId y, por sede, habitaciones y módulos («20:lavanderia,8»). */
const MODULO = '[a-z0-9-]{1,60}';
const SEDE_PLAN = `\\d{0,4}(?::${MODULO}(?:\\.${MODULO}){0,59})?`;
const PLAN = `plan=${SEDE_PLAN}(?:,${SEDE_PLAN}){0,199}`;
const ARMADOR = new RegExp(`^/arma-tu-plan(?:\\?(?:con=${UUID}(?:&${PLAN})?|${PLAN}))?$`);
const LARGO_ARMADOR = 2_000;
const DESTINOS = new RegExp(
  `^/(?:${EQUIPO}|${SEDES}|${HABITACIONES}|${TARIFAS}|${HUESPEDES}|${RESERVAS}|${EMPRESAS}|${CAJA}|${PAGAR}|llegadas|cierre-dia|calendario|limpieza(?:/repartir)?|politicas|actividad|${INFORMES}|mi-plan)?$`,
);

export type Destino =
  | '/'
  | `/equipo${string}`
  | `/sedes${string}`
  | `/habitaciones${string}`
  | `/tarifas${string}`
  | `/huespedes${string}`
  | `/reservas${string}`
  | `/empresas${string}`
  | `/caja${string}`
  | `/pagar/${string}`
  | '/llegadas'
  | '/cierre-dia'
  | '/calendario'
  | '/limpieza'
  | '/limpieza/repartir'
  | '/politicas'
  | '/actividad'
  | `/informes${string}`
  | '/mi-plan'
  | `/arma-tu-plan${string}`;

export function destinoSeguro(valor: unknown): Destino {
  if (typeof valor !== 'string') return '/';
  const conocido =
    (valor.length <= 120 && DESTINOS.test(valor)) ||
    (valor.length <= LARGO_ARMADOR && ARMADOR.test(valor));
  return conocido ? (valor as Destino) : '/';
}

/** El armador con el plan que se lleva escrito, para seguir con él tras crear la cuenta o entrar (#82). */
export function volverAlArmador({
  con,
  plan,
}: {
  readonly con?: string | undefined;
  readonly plan?: string | undefined;
}): Destino {
  const cuales = [con && `con=${con}`, plan && `plan=${plan}`].filter(Boolean);
  const completo = destinoSeguro(`/arma-tu-plan?${cuales.join('&')}`);
  if (completo !== '/') return completo;
  // Un plan demasiado largo o mal escrito se queda; el elegido y el armador, no.
  const sinPlan = destinoSeguro(`/arma-tu-plan?con=${con ?? ''}`);
  return sinPlan === '/' ? '/arma-tu-plan' : sinPlan;
}

export function leerVolver(busqueda: Record<string, unknown>): { volver?: Destino } {
  const destino = destinoSeguro(busqueda.volver);
  return destino === '/' ? {} : { volver: destino };
}
