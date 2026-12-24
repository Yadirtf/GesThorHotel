import {
  exito,
  fallo,
  leerTelefono,
  leerTextoVisible,
  Nit,
  type Resultado,
} from '@gesthor/dominio';
import { normalizarCorreo } from '../../../compartido/dominio/correo';
import { type Credito, type CreditoPedido, leerCredito } from './credito';
import {
  type CodigoErrorCompanias,
  errorCompanias,
  type ErrorCompanias,
} from './errores-companias';

/** Lo que se puede cambiar después de registrarla. */
export interface DatosCompania {
  readonly razonSocial: string;
  readonly correo: string | null;
  readonly telefono: string | null;
  /** null: paga al salir. */
  readonly credito: Credito | null;
}

/** Una empresa o agencia a la que factura el hotel (#92). No confundir con `empresa`, el hotel que usa GesThorHotel. */
export interface Compania extends DatosCompania {
  readonly companiaId: string;
  readonly nit: Nit;
  readonly archivada: boolean;
  readonly version: number;
}

export interface DatosPedidos {
  readonly razonSocial: string;
  readonly correo: string | null;
  readonly telefono: string | null;
  readonly credito: CreditoPedido | null;
}

type Leido<T> = Resultado<T, ErrorCompanias>;
const mal = (codigo: CodigoErrorCompanias) => fallo(errorCompanias(codigo));

export function leerNit(texto: string): Leido<Nit> {
  const nit = Nit.deTexto(texto);
  if (nit.ok) return nit;
  return mal(
    nit.error.codigo === 'nit.digito_invalido' ? 'compania.nit_digito' : 'compania.nit_invalido',
  );
}

export function leerDatos(datos: DatosPedidos): Leido<DatosCompania> {
  const razonSocial = leerTextoVisible(datos.razonSocial, { minimo: 2, maximo: 200 });
  if (razonSocial === null) return mal('compania.razon_social_invalida');
  const correo = datos.correo === null ? null : normalizarCorreo(datos.correo);
  if (correo === null && datos.correo !== null) return mal('compania.correo_invalido');
  const telefono = datos.telefono === null ? null : leerTelefono(datos.telefono);
  if (telefono === null && datos.telefono !== null) return mal('compania.telefono_invalido');
  if (correo === null && telefono === null) return mal('compania.sin_contacto');
  const credito = leerCredito(datos.credito);
  return credito.ok ? exito({ razonSocial, correo, telefono, credito: credito.valor }) : credito;
}

/** Los datos guardados, como si alguien los hubiera escrito: para completar un cambio parcial. */
export const comoPedidos = ({ razonSocial, correo, telefono, credito }: DatosCompania) => ({
  razonSocial,
  correo,
  telefono,
  credito: credito && { plazoDias: credito.plazoDias, cupo: credito.cupo?.aTexto() ?? null },
});

/** Qué datos son distintos. */
export function camposDistintos(uno: DatosCompania, otro: DatosCompania): (keyof DatosCompania)[] {
  const [a, b] = [comoPedidos(uno), comoPedidos(otro)];
  return (['razonSocial', 'correo', 'telefono', 'credito'] as const).filter(
    (campo) => JSON.stringify(a[campo]) !== JSON.stringify(b[campo]),
  );
}
