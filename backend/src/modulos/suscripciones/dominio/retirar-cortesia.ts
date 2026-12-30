import { CODIGO_NUCLEO, type Catalogo, type CodigoModulo } from '@gesthor/catalogo';
import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { coberturaDe } from './cobertura';
import { type CodigoErrorDerecho, type ErrorDerecho, errorDerecho } from './errores-derecho';
import {
  motivoValido,
  type Movimiento,
  type MovimientoNuevo,
  type OrigenDerecho,
  type Situacion,
} from './movimiento';
import { cubren, sigueVivo, tramosDe, unir } from './vigencia';

export interface PeticionRetiro {
  /** Con el vencimiento que vio quien lo retira: si cambió entretanto, no se corta algo que no ha visto. */
  readonly modulos: readonly { readonly modulo: CodigoModulo; readonly venceEn: Date }[];
  readonly motivo: string;
}

const GRATIS = ['prueba', 'regalo'] as const satisfies readonly OrigenDerecho[];

/**
 * Los cortes de las pruebas y los regalos de esos módulos (#112); ninguno si ya se retiraron. Lo pagado no se toca: lo
 * apaga la devolución de su pago, que es la que devuelve el dinero.
 */
export function validarRetiro(
  { modulos, ...peticion }: PeticionRetiro,
  { movimientos, ahora }: Situacion,
  versiones: readonly Catalogo[],
): Resultado<readonly MovimientoNuevo[], ErrorDerecho> {
  const motivo = peticion.motivo.trim();
  const codigos = new Set(modulos.map((m) => m.modulo));
  if (codigos.size === 0) return fallo(errorDerecho('derecho.sin_modulos'));
  if (codigos.has(CODIGO_NUCLEO)) return fallo(errorDerecho('derecho.nucleo_implicito'));
  if (!motivoValido(motivo)) return fallo(errorDerecho('derecho.motivo_invalido'));
  // Un módulo repetido con dos vencimientos tampoco pasa: uno de los dos no es el de ahora.
  for (const pedido of modulos) {
    const problema = problemaDe(pedido, movimientos, ahora);
    if (problema) return fallo(errorDerecho(problema));
  }
  const cortes = [...codigos].flatMap((modulo) =>
    gratisVivos(movimientos, modulo, ahora).map((origen): MovimientoNuevo => ({
      modulo,
      tipo: 'revocar',
      origen,
      desde: ahora,
      venceEn: null,
      motivo,
      pagoRef: null,
      solicitudId: null,
    })),
  );
  return dejaAlgoCojo([...movimientos, ...cortes], cortes, ahora, versiones)
    ? fallo(errorDerecho('derecho.dependiente_activo'))
    : exito(cortes);
}

const gratisVivos = (movimientos: readonly Movimiento[], modulo: CodigoModulo, ahora: Date) =>
  GRATIS.filter((origen) => sigueVivo(tramosDe(movimientos, modulo).get(origen) ?? [], ahora));

function problemaDe(
  { modulo, venceEn }: PeticionRetiro['modulos'][number],
  movimientos: readonly Movimiento[],
  ahora: Date,
): CodigoErrorDerecho | null {
  const suyos = movimientos.filter((m) => m.modulo === modulo);
  if (suyos.length === 0) return 'derecho.sin_derecho';
  const cobertura = coberturaDe(suyos, modulo, ahora);
  const esLoQueSeVio = cobertura?.venceEn?.getTime() === venceEn.getTime();
  if (gratisVivos(suyos, modulo, ahora).length === 0) {
    const yaSeRetiro = suyos.some((m) => m.tipo === 'revocar' && m.origen !== 'suscripcion');
    const pagado = sigueVivo(tramosDe(suyos, modulo).get('suscripcion') ?? [], ahora);
    // Repetir un retiro no es un error aunque después se haya pagado; pedir que se corte lo pagado, sí.
    return pagado && (esLoQueSeVio || !yaSeRetiro) ? 'derecho.pagado' : null;
  }
  if (cobertura?.origen === 'suscripcion') return 'derecho.pagado';
  return esLoQueSeVio ? null : 'derecho.cambio_entretanto';
}

/** Si a un módulo que sigue encendido le faltaría, en algún momento, otro que se acaba de cortar. */
function dejaAlgoCojo(
  resultante: readonly Movimiento[],
  cortes: readonly MovimientoNuevo[],
  ahora: Date,
  versiones: readonly Catalogo[],
): boolean {
  const cortados = new Set(cortes.map((c) => c.modulo));
  return [...new Set(resultante.map((m) => m.modulo))].some((modulo) => {
    // En todas las versiones: uno retirado del catálogo también puede seguir encendido.
    const necesita = versiones
      .flatMap((v) => v.dependenciasDe(modulo))
      .filter((d) => cortados.has(d.codigo));
    if (necesita.length === 0) return false;
    const vivos = unir(tramosDe(resultante, modulo))
      .map((t) => ({ ...t, desde: Math.max(t.desde, ahora.getTime()) }))
      .filter((t) => t.desde < t.hasta);
    return necesita.some((d) => {
      const deLoQueNecesita = unir(tramosDe(resultante, d.codigo));
      return vivos.some((t) => !cubren(deLoQueNecesita, t));
    });
  });
}
