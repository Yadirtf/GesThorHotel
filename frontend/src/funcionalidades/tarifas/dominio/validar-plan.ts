import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';

import {
  type AjustesPlan,
  MAYOR_DESCUENTO,
  MAYOR_SUPLEMENTO,
  MENOR_SUPLEMENTO,
  type Plan,
} from './planes';
import { claseDe, estaLlena, textoLlena } from './clase-plan';
import type { Campos } from './tarifas';

/** Los ajustes como están en los campos: solo cifras. «0» es lo mismo que vacío. */
export interface AjustesEscritos {
  readonly suplemento: string;
  readonly descuento: string;
}
export interface PlanEscrito extends AjustesEscritos {
  readonly nombre: string;
  readonly noReembolsable: boolean;
  readonly convenio: boolean;
}

/** Los campos que se revisan juntos: con llenar uno basta. */
export const CAMPOS_AJUSTES: readonly string[] = ['suplemento', 'descuento', 'ajustes'];

export const escribirAjustes = ({ suplemento, descuento }: AjustesPlan): AjustesEscritos => ({
  suplemento: suplemento ? (suplemento.centavos / 100n).toString() : '',
  descuento: String(descuento ?? ''),
});

export function leerAjustes(escritos: AjustesEscritos): Resultado<AjustesPlan, Campos> {
  const suplemento = /[1-9]/.test(escritos.suplemento)
    ? Dinero.dePesos(BigInt(escritos.suplemento))
    : null;
  const descuento = /[1-9]/.test(escritos.descuento) ? Number(escritos.descuento) : null;
  const errores: Campos = {
    ...(suplemento?.esMenorQue(MENOR_SUPLEMENTO)
      ? { suplemento: 'Escribe el valor completo, con los miles: $ 20.000, no 20.' }
      : {}),
    ...(suplemento?.esMayorQue(MAYOR_SUPLEMENTO)
      ? { suplemento: 'Este valor va hasta $ 1.000.000.' }
      : {}),
    ...(descuento !== null && descuento > MAYOR_DESCUENTO
      ? { descuento: `Escribe un número entre 1 y ${MAYOR_DESCUENTO}.` }
      : {}),
    ...(suplemento === null && descuento === null
      ? { ajustes: 'Escribe cuánto suma o cuánto descuenta.' }
      : {}),
  };
  return Object.keys(errores).length > 0 ? fallo(errores) : exito({ suplemento, descuento });
}

/** La API decide; aquí se marca todo lo que falta de una vez. */
export function validarPlan(
  escrito: PlanEscrito,
  activos: readonly Plan[],
): Resultado<Omit<Plan, 'planId'>, Campos> {
  const nombre = escrito.nombre.normalize('NFC').trim().replace(/\s+/g, ' ');
  const ajustes = leerAjustes(escrito);
  const repetido = activos.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase());
  const clase = claseDe(escrito);
  const errores: Campos = {
    ...(estaLlena(activos, clase) ? { convenio: textoLlena(clase) } : {}),
    ...(nombre.length < 2 ? { nombre: 'Escribe el nombre, por ejemplo Con desayuno.' } : {}),
    ...(repetido ? { nombre: 'Ya tienes un plan con ese nombre.' } : {}),
    // Recepción cree lo que lee: el nombre no puede prometer lo contrario de la condición.
    ...(!escrito.noReembolsable && /no reembolsable/i.test(nombre)
      ? {
          noReembolsable:
            'El nombre dice «No reembolsable». Marca «No reembolsable» o cambia el nombre.',
        }
      : {}),
    ...(ajustes.ok ? {} : ajustes.error),
  };
  if (!ajustes.ok || Object.keys(errores).length > 0) return fallo(errores);
  const { noReembolsable, convenio } = escrito;
  return exito({ nombre, ...ajustes.valor, noReembolsable, convenio });
}
