import type { CodigoModulo } from '@gesthor/catalogo';
import type { Fecha, Resultado } from '@gesthor/dominio';

import {
  conLoQueNecesita,
  type Hotel,
  type ModuloDeSede,
  type Origen,
  type OrigenCortesia,
} from './cortesia';

export interface PlanDeCliente {
  readonly nombre: string;
  readonly estado: 'vigente' | 'vencido';
  readonly ultimoDia: string;
}

/** Un renglón de la lista de clientes. */
export interface Cliente {
  readonly hotelId: string;
  readonly razonSocial: string;
  readonly desde: Fecha;
  /** Las activas; `nombres` trae las primeras. */
  readonly sedes: { readonly cuantas: number; readonly nombres: readonly string[] };
  /** null: nunca ha pagado uno. */
  readonly plan: PlanDeCliente | null;
  readonly modulos: readonly { readonly modulo: CodigoModulo; readonly sedes: number }[];
}
export interface PaginaDeClientes {
  readonly clientes: readonly Cliente[];
  readonly siguiente: string | null;
}

/** Lo que se dio, se pagó o se retiró. */
export interface CambioDeModulo {
  readonly sedeId: string;
  readonly modulo: CodigoModulo;
  readonly tipo: 'otorgar' | 'revocar';
  readonly origen: Origen;
  /** null: no vence, o es un retiro. */
  readonly ultimoDia: Fecha | null;
  readonly motivo: string | null;
  readonly cuando: Date;
}

/** Un cliente con todo lo que la consola sabe de él. */
export interface FichaCliente extends Hotel {
  readonly desde: Fecha;
  readonly plan: PlanDeCliente | null;
  /** Lo último primero. */
  readonly historial: readonly CambioDeModulo[];
}

/** Una prueba o un regalo que sigue encendido. Lo pagado no se retira desde aquí. */
export interface Retirable extends ModuloDeSede {
  readonly origen: OrigenCortesia;
  readonly venceEn: string;
}
export const sePuedeRetirar = (m: ModuloDeSede): m is Retirable =>
  m.estado === 'activo' && m.origen !== 'suscripcion' && m.venceEn !== null;

/** El módulo y, detrás, los que no funcionan sin él. Si alguno está pagado, no va: la API dirá por qué no se puede. */
export const seRetiranCon = (
  cual: Retirable,
  deLaSede: readonly ModuloDeSede[],
): readonly Retirable[] => [
  cual,
  ...deLaSede
    .filter(sePuedeRetirar)
    .filter((m) => m.modulo !== cual.modulo && conLoQueNecesita(m.modulo).includes(cual.modulo)),
];

export interface Retiro {
  readonly hotelId: string;
  readonly sedeId: string;
  /** Con el vencimiento que se vio: si cambió entretanto, la API no retira nada. */
  readonly modulos: readonly { readonly modulo: CodigoModulo; readonly venceEn: string }[];
  readonly motivo: string;
}

export type ErrorClientes =
  | {
      readonly tipo: 'rechazada';
      readonly mensaje: string;
      /** Con otro texto, o más tarde, lo mismo sí puede pasar: lo escrito se conserva. */
      readonly corregible: boolean;
    }
  | {
      readonly tipo:
        | 'no-encontrado'
        | 'inexistente'
        | 'sin-permiso'
        | 'sin-sesion'
        | 'sin-conexion'
        | 'sin-respuesta'
        | 'inesperado';
    };
export type Respuesta<T> = Promise<Resultado<T, ErrorClientes>>;
