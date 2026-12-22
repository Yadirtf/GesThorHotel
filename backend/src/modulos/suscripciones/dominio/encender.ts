import { CODIGO_NUCLEO, type Catalogo, type CodigoModulo } from '@gesthor/catalogo';
import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { type CodigoErrorDerecho, type ErrorDerecho, errorDerecho } from './errores-derecho';
import type { Movimiento, MovimientoNuevo } from './movimiento';
import { cubren, type Tramo, tramosDe, unir } from './vigencia';

/** Encender módulos de una sede: por un pago aprobado, o de prueba o regalo con motivo y vencimiento. */
export type PeticionEncender = { readonly modulos: readonly CodigoModulo[] } & (
  | {
      readonly origen: 'suscripcion';
      /** Referencia del cobro verificado. La misma referencia nunca otorga dos veces el mismo módulo. */
      readonly pagoRef: string;
      readonly desde: Date;
      readonly venceEn: Date | null;
    }
  | {
      readonly origen: 'prueba' | 'regalo';
      readonly motivo: string;
      readonly venceEn: Date;
    }
);

export interface Situacion {
  readonly movimientos: readonly Movimiento[];
  readonly ahora: Date;
}

const MS_DIA = 86_400_000;

/**
 * Los movimientos que faltan para cumplir la petición; ninguno si ya está cumplida (un reintento). Se valida el
 * resultado completo: un módulo y su dependencia pueden encenderse juntos.
 */
export function validarEncender(
  peticion: PeticionEncender,
  { movimientos, ahora }: Situacion,
  catalogo: Catalogo | undefined,
): Resultado<readonly MovimientoNuevo[], ErrorDerecho> {
  const modulos = [...new Set(peticion.modulos)];
  if (modulos.length === 0) return fallo(errorDerecho('derecho.sin_modulos'));
  const nuevos = modulos.map((modulo) => aMovimiento(peticion, modulo, ahora));
  const invalido = nuevos.map((n) => problemaDeForma(n, ahora)).find((p) => p !== null);
  if (invalido) return fallo(errorDerecho(invalido));

  const faltantes: MovimientoNuevo[] = [];
  for (const nuevo of nuevos) {
    const previo = yaOtorgado(nuevo, movimientos);
    if (previo === 'conflicto') return fallo(errorDerecho('derecho.pago_en_conflicto'));
    if (previo === 'no') faltantes.push(nuevo);
  }
  if (faltantes.length === 0) return exito([]);
  if (!catalogo) return fallo(errorDerecho('derecho.sin_catalogo'));
  const problema = problemaDeCatalogo(faltantes, { movimientos, ahora }, catalogo);
  return problema ? fallo(errorDerecho(problema)) : exito(faltantes);
}

function aMovimiento(p: PeticionEncender, modulo: CodigoModulo, ahora: Date): MovimientoNuevo {
  const comun = { modulo, tipo: 'otorgar', origen: p.origen, venceEn: p.venceEn } as const;
  return p.origen === 'suscripcion'
    ? { ...comun, desde: p.desde, motivo: null, pagoRef: p.pagoRef.trim() }
    : { ...comun, desde: ahora, motivo: p.motivo.trim(), pagoRef: null };
}

const tramoDe = (m: Movimiento): Tramo => ({
  desde: m.desde.getTime(),
  hasta: m.venceEn?.getTime() ?? Infinity,
});

function problemaDeForma(nuevo: MovimientoNuevo, ahora: Date): CodigoErrorDerecho | null {
  const { desde, hasta } = tramoDe(nuevo);
  // La comparación negada también rechaza fechas inválidas (NaN).
  if (!(hasta > desde)) return 'derecho.vigencia_invalida';
  if (nuevo.pagoRef !== null) {
    return nuevo.pagoRef.length >= 1 && nuevo.pagoRef.length <= 100
      ? null
      : 'derecho.pago_invalido';
  }
  if (!motivoValido(nuevo.motivo)) return 'derecho.motivo_invalido';
  return nuevo.venceEn !== null && nuevo.venceEn > ahora ? null : 'derecho.vigencia_invalida';
}

export const motivoValido = (motivo: string | null): boolean =>
  motivo !== null && motivo.length >= 1 && motivo.length <= 500;

/**
 * Un pago ya registrado no vuelve a otorgar, aunque después se haya revocado: un aviso tardío de Wompi no
 * reenciende lo apagado. Una prueba o un regalo no se repite si su origen ya cubre todo el tiempo pedido.
 */
function yaOtorgado(
  nuevo: MovimientoNuevo,
  movimientos: readonly Movimiento[],
): 'si' | 'no' | 'conflicto' {
  if (nuevo.pagoRef !== null) {
    const previo = movimientos.find(
      (m) => m.pagoRef === nuevo.pagoRef && m.modulo === nuevo.modulo,
    );
    if (!previo) return 'no';
    const [a, b] = [tramoDe(previo), tramoDe(nuevo)];
    return a.desde === b.desde && a.hasta === b.hasta ? 'si' : 'conflicto';
  }
  const propios = tramosDe(movimientos, nuevo.modulo).get(nuevo.origen) ?? [];
  return cubren(propios, tramoDe(nuevo)) ? 'si' : 'no';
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
    if (nuevo.origen !== 'suscripcion' && hasta - desde > catalogo.diasMaximosPrueba * MS_DIA) {
      return 'derecho.vigencia_invalida';
    }
    // Lo que ya pasó no importa: la dependencia debe cubrir de aquí en adelante.
    const pendiente = { desde: Math.max(desde, ahora.getTime()), hasta };
    const cubierto = catalogo
      .dependenciasDe(nuevo.modulo)
      .every((d) => cubren(unir(tramosDe(resultante, d.codigo)), pendiente));
    if (!cubierto) return 'derecho.dependencia_faltante';
  }
  return null;
}
