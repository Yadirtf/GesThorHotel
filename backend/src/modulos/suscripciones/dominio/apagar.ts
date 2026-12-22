import { CODIGO_NUCLEO, type Catalogo, type CodigoModulo } from '@gesthor/catalogo';
import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { motivoValido, type Situacion } from './encender';
import { type ErrorDerecho, errorDerecho } from './errores-derecho';
import type { MovimientoNuevo } from './movimiento';
import { sigueVivo, tramosDe, unir } from './vigencia';

export interface PeticionApagar {
  readonly modulos: readonly CodigoModulo[];
  readonly motivo: string;
}

/**
 * Un corte por cada origen que siga vivo (vigente o futuro) en los módulos pedidos; ninguno si ya estaban
 * apagados. No exige que el módulo siga en el catálogo vigente: uno retirado también se puede apagar. Por eso
 * las dependencias se miran en todas las versiones publicadas.
 */
export function validarApagar(
  peticion: PeticionApagar,
  { movimientos, ahora }: Situacion,
  versiones: readonly Catalogo[],
): Resultado<readonly MovimientoNuevo[], ErrorDerecho> {
  const modulos = [...new Set(peticion.modulos)];
  const motivo = peticion.motivo.trim();
  if (modulos.length === 0) return fallo(errorDerecho('derecho.sin_modulos'));
  if (modulos.includes(CODIGO_NUCLEO)) return fallo(errorDerecho('derecho.nucleo_implicito'));
  if (!motivoValido(motivo)) return fallo(errorDerecho('derecho.motivo_invalido'));
  if (!modulos.every((modulo) => movimientos.some((m) => m.modulo === modulo))) {
    return fallo(errorDerecho('derecho.sin_derecho'));
  }
  const cortes = modulos.flatMap((modulo) =>
    [...tramosDe(movimientos, modulo)]
      .filter(([, tramos]) => sigueVivo(tramos, ahora))
      .map(([origen]): MovimientoNuevo => ({
        modulo,
        tipo: 'revocar',
        origen,
        desde: ahora,
        venceEn: null,
        motivo,
        pagoRef: null,
      })),
  );
  const apagados = new Set(cortes.map((c) => c.modulo));
  const quedan = new Set(movimientos.map((m) => m.modulo).filter((m) => !modulos.includes(m)));
  for (const modulo of quedan) {
    if (!sigueVivo(unir(tramosDe(movimientos, modulo)), ahora)) continue;
    const necesita = versiones.flatMap((v) => v.dependenciasDe(modulo)).map((d) => d.codigo);
    if (necesita.some((d) => apagados.has(d))) {
      return fallo(errorDerecho('derecho.dependiente_activo'));
    }
  }
  return exito(cortes);
}
