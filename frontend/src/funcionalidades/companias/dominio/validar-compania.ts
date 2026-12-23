import {
  Dinero,
  exito,
  fallo,
  leerTelefono,
  leerTextoVisible,
  Nit,
  type Resultado,
} from '@gesthor/dominio';

import type { Campos, Compania, Credito } from './companias';

/** Los campos tal como están escritos. `cupo` son solo cifras; vacío, sin tope. */
export interface DatosEscritos {
  readonly razonSocial: string;
  readonly correo: string;
  readonly telefono: string;
  readonly conCredito: boolean;
  readonly plazo: string;
  readonly cupo: string;
}
export interface CompaniaEscrita extends DatosEscritos {
  readonly nit: string;
}

export interface DatosCompania {
  readonly razonSocial: string;
  readonly correo: string | null;
  readonly telefono: string | null;
  readonly credito: Credito | null;
}

export const PLAZO_MAXIMO = 90;
const CORREO = /^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$/;

const errorDeNit = (texto: string): string | null => {
  const nit = Nit.deTexto(texto.trim());
  if (nit.ok) return null;
  return nit.error.codigo === 'nit.digito_invalido'
    ? 'El dígito de verificación no corresponde a ese NIT.'
    : 'Escribe el NIT como aparece en el RUT, entre 6 y 15 números.';
};

function erroresDeContacto({ correo, telefono }: DatosEscritos): Campos {
  const [conCorreo, conTelefono] = [correo.trim(), telefono.trim()];
  if (!conCorreo && !conTelefono) {
    return { correo: 'Escribe el correo o el teléfono: sin uno no podrás cobrarle.' };
  }
  return {
    ...(conCorreo && (conCorreo.length > 254 || !CORREO.test(conCorreo))
      ? { correo: 'Escribe un correo válido y sin tildes, como pagos@empresa.com.' }
      : {}),
    ...(conTelefono && !leerTelefono(conTelefono)
      ? { telefono: 'Escribe los 10 números del teléfono, con el 60 si es fijo.' }
      : {}),
  };
}

function leerCredito({ conCredito, plazo, cupo }: DatosEscritos): Credito | null | Campos {
  if (!conCredito) return null;
  const plazoDias = /^\d{1,3}$/.test(plazo.trim()) ? Number(plazo) : 0;
  const conPlazo = plazoDias >= 1 && plazoDias <= PLAZO_MAXIMO;
  if (!conPlazo || cupo === '0') {
    return {
      ...(conPlazo ? {} : { plazo: 'Escribe cuántos días le das, entre 1 y 90.' }),
      ...(cupo === '0' ? { cupo: 'Escribe un tope mayor que cero, o déjalo vacío.' } : {}),
    };
  }
  return { plazoDias, cupo: cupo === '' ? null : Dinero.dePesos(BigInt(cupo)) };
}

const esCredito = (leido: Credito | Campos): leido is Credito => 'plazoDias' in leido;

/** Los mismos límites que la API: así el error aparece sin ir a la red. */
export function leerDatos(escritos: DatosEscritos): Resultado<DatosCompania, Campos> {
  const razonSocial = leerTextoVisible(escritos.razonSocial, { minimo: 2, maximo: 200 });
  const credito = leerCredito(escritos);
  const conCredito = credito === null || esCredito(credito);
  const errores: Campos = {
    ...(razonSocial ? {} : { razonSocial: 'Escribe la razón social como aparece en el RUT.' }),
    ...erroresDeContacto(escritos),
    ...(conCredito ? {} : credito),
  };
  if (!razonSocial || !conCredito || Object.keys(errores).length > 0) return fallo(errores);
  return exito({
    razonSocial,
    correo: escritos.correo.trim().toLowerCase() || null,
    telefono: escritos.telefono.trim() ? leerTelefono(escritos.telefono) : null,
    credito,
  });
}

export function leerCompania(
  escrita: CompaniaEscrita,
): Resultado<DatosCompania & { readonly nit: string }, Campos> {
  const nit = errorDeNit(escrita.nit);
  const datos = leerDatos(escrita);
  if (nit) return fallo({ nit, ...(datos.ok ? {} : datos.error) });
  return datos.ok ? exito({ nit: escrita.nit.trim(), ...datos.valor }) : datos;
}

const mismoCredito = (a: Credito | null, b: Credito | null): boolean =>
  a?.plazoDias === b?.plazoDias && a?.cupo?.centavos === b?.cupo?.centavos;

/** Solo lo que cambió frente a lo guardado: así dos personas pueden corregir datos distintos sin pisarse. */
export function cambiosDe(previa: Compania, datos: DatosCompania): Partial<DatosCompania> {
  return {
    ...(datos.razonSocial === previa.razonSocial ? {} : { razonSocial: datos.razonSocial }),
    ...(datos.correo === previa.correo ? {} : { correo: datos.correo }),
    ...(datos.telefono === previa.telefono ? {} : { telefono: datos.telefono }),
    ...(mismoCredito(datos.credito, previa.credito) ? {} : { credito: datos.credito }),
  };
}
