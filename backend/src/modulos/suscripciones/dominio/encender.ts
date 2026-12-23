import { CODIGO_NUCLEO, type Catalogo, type CodigoModulo } from '@gesthor/catalogo';
import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { faltantesDeCortesia, type PeticionCortesia, problemaDeCortesia } from './cortesia';
import { type CodigoErrorDerecho, type ErrorDerecho, errorDerecho } from './errores-derecho';
import type { Movimiento, MovimientoNuevo, Situacion } from './movimiento';
import { cubren, type Tramo, tramosDe, unir } from './vigencia';

/** Encender módulos de una sede: por un pago aprobado, o de prueba o regalo con motivo y vencimiento. */
export type PeticionEncender = PeticionPago | PeticionCortesia;

interface PeticionPago {
  readonly modulos: readonly CodigoModulo[];
  readonly origen: 'suscripcion';
  /** Referencia del cobro verificado. La misma referencia nunca otorga dos veces el mismo módulo. */
  readonly pagoRef: string;
  readonly desde: Date;
  readonly venceEn: Date | null;
}

/**
 * Los movimientos que faltan para cumplir la petición; ninguno si ya está cumplida (un reintento). Se valida el
 * resultado completo: un módulo y su dependencia pueden encenderse juntos.
 */
export function validarEncender(
  peticion: PeticionEncender,
  situacion: Situacion,
  catalogo: Catalogo | undefined,
): Resultado<readonly MovimientoNuevo[], ErrorDerecho> {
  // Siempre en el mismo orden: dos sedes del hotel a la vez no se bloquean entre sí en el índice de la prueba única.
  const modulos = [...new Set(peticion.modulos)].sort();
  if (modulos.length === 0) return fallo(errorDerecho('derecho.sin_modulos'));
  const faltantes =
    peticion.origen === 'suscripcion'
      ? faltantesDePago(peticion, modulos, situacion)
      : faltantesDeCortesia(peticion, modulos, situacion);
  if (!faltantes.ok) return fallo(errorDerecho(faltantes.error));
  if (faltantes.valor.length === 0) return exito([]);
  if (!catalogo) return fallo(errorDerecho('derecho.sin_catalogo'));
  const problema =
    problemaDeCatalogo(faltantes.valor, situacion, catalogo) ??
    (peticion.origen === 'suscripcion'
      ? null
      : problemaDeCortesia(peticion, faltantes.valor, situacion, catalogo.diasMaximosPrueba));
  return problema ? fallo(errorDerecho(problema)) : exito(faltantes.valor);
}

const tramoDe = (m: Movimiento): Tramo => ({
  desde: m.desde.getTime(),
  hasta: m.venceEn?.getTime() ?? Infinity,
});

/**
 * Un pago ya registrado no vuelve a otorgar, aunque después se haya revocado: un aviso tardío de Wompi no
 * reenciende lo apagado.
 */
function faltantesDePago(
  { desde, venceEn, ...peticion }: PeticionPago,
  modulos: readonly CodigoModulo[],
  { movimientos }: Situacion,
): Resultado<readonly MovimientoNuevo[], CodigoErrorDerecho> {
  const pagoRef = peticion.pagoRef.trim();
  // La comparación negada también rechaza fechas inválidas (NaN).
  if (!((venceEn?.getTime() ?? Infinity) > desde.getTime())) {
    return fallo('derecho.vigencia_invalida');
  }
  if (pagoRef.length < 1 || pagoRef.length > 100) return fallo('derecho.pago_invalido');
  const faltantes: MovimientoNuevo[] = [];
  for (const modulo of modulos) {
    const nuevo: MovimientoNuevo = {
      modulo,
      tipo: 'otorgar',
      origen: 'suscripcion',
      desde,
      venceEn,
      motivo: null,
      pagoRef,
      solicitudId: null,
    };
    const previo = movimientos.find(
      (m) => m.tipo === 'otorgar' && m.pagoRef === pagoRef && m.modulo === modulo,
    );
    if (!previo) faltantes.push(nuevo);
    else {
      const [a, b] = [tramoDe(previo), tramoDe(nuevo)];
      if (a.desde !== b.desde || a.hasta !== b.hasta) return fallo('derecho.pago_en_conflicto');
    }
  }
  return exito(faltantes);
}

function problemaDeCatalogo(
  nuevos: readonly MovimientoNuevo[],
  { movimientos, ahora }: Situacion,
  catalogo: Catalogo,
): CodigoErrorDerecho | null {
  const resultante = [...movimientos, ...nuevos];
  for (const nuevo of nuevos) {
    if (nuevo.modulo === CODIGO_NUCLEO) return 'derecho.nucleo_implicito';
    const modulo = catalogo.buscar(nuevo.modulo);
    if (!modulo) return 'derecho.modulo_desconocido';
    if (modulo.estado !== 'disponible') return 'derecho.modulo_no_disponible';
    const { desde, hasta } = tramoDe(nuevo);
    // Lo que ya pasó no importa: la dependencia debe cubrir de aquí en adelante.
    const pendiente = { desde: Math.max(desde, ahora.getTime()), hasta };
    const cubierto = catalogo
      .dependenciasDe(nuevo.modulo)
      .every((d) => cubren(unir(tramosDe(resultante, d.codigo)), pendiente));
    if (!cubierto) return 'derecho.dependencia_faltante';
  }
  return null;
}
