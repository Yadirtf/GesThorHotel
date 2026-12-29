import {
  documentosPosibles,
  exito,
  fallo,
  leerDocumento,
  leerTelefono,
  type Resultado,
  type TipoDocumento,
} from '@gesthor/dominio';

import type { DocumentoLeido } from './documento-leido';
import type { Campos, Canal, DatosHuesped } from './huespedes';

/** Lo escrito en el formulario, tal como está en los campos. */
export interface HuespedEscrito {
  readonly nombres: string;
  readonly apellidos: string;
  readonly tipoDocumento: TipoDocumento | '';
  readonly numero: string;
  readonly telefono: string;
}
export interface PermisoEscrito {
  readonly canal: Canal | null;
  /** La persona dijo que sí al texto. */
  readonly acepta: boolean;
}

const ALGUNA_LETRA = /\p{L}/u;
const TELEFONO = 'Escribe los 10 números del celular, o empieza con + si es de otro país.';

const vacioANull = (texto: string): string | null => (texto.trim() === '' ? null : texto.trim());

function errorDocumento({ tipoDocumento, numero }: HuespedEscrito): Campos {
  if (numero.trim() === '') {
    return tipoDocumento === ''
      ? {}
      : { 'documento.numero': 'Escribe el número o quita el tipo de documento.' };
  }
  if (tipoDocumento === '') return { 'documento.tipo': 'Elige el tipo de documento.' };
  return leerDocumento(tipoDocumento, numero)
    ? {}
    : { 'documento.numero': 'Revisa el número: no corresponde a ese tipo de documento.' };
}

/** Al corregir: si ya tiene documento y si se abrió el cambio, que entonces no puede quedar vacío. */
export interface DocumentoPrevio {
  readonly conDocumento?: boolean;
  readonly cambiando?: boolean;
}

/** Los datos del huésped. La API vuelve a revisarlos: aquí se marca todo de una vez. */
export function validarHuesped(
  escrito: HuespedEscrito,
  { conDocumento = false, cambiando = false }: DocumentoPrevio = {},
): Resultado<DatosHuesped, Campos> {
  const { nombres, tipoDocumento } = escrito;
  const [apellidos, numero, telefono] = [escrito.apellidos, escrito.numero, escrito.telefono].map(
    vacioANull,
  ) as [string | null, string | null, string | null];
  const errores: Campos = {
    // En el orden de la pantalla: así los lista el resumen.
    ...(cambiando && numero === null
      ? { 'documento.numero': 'Escribe el número nuevo o deja el que tenía.' }
      : errorDocumento(escrito)),
    ...(numero === null && tipoDocumento === '' && telefono === null && !conDocumento
      ? {
          'documento.numero':
            'Escribe el documento o el celular: sin uno no podrás encontrarlo después.',
        }
      : {}),
    ...(ALGUNA_LETRA.test(nombres)
      ? {}
      : { nombres: 'Escribe los nombres como aparecen en el documento.' }),
    ...(apellidos !== null && !ALGUNA_LETRA.test(apellidos)
      ? { apellidos: 'Escribe los apellidos como aparecen en el documento.' }
      : {}),
    ...(telefono !== null && !leerTelefono(telefono) ? { telefono: TELEFONO } : {}),
  };
  if (Object.keys(errores).length > 0) return fallo(errores);
  return exito({
    nombres: nombres.trim(),
    apellidos,
    telefono,
    documento: numero === null || tipoDocumento === '' ? null : { tipo: tipoDocumento, numero },
  });
}

/** Sin un sí no se guarda nada (Ley 1581). Sin `telefono` no se revisa: con la ficha bloqueada no se ve. */
export function validarPermiso(
  { canal, acepta }: PermisoEscrito,
  telefono?: string | null,
): Campos {
  if (!canal) return { canal: 'Elige cómo te está autorizando.' };
  return {
    ...(canal === 'whatsapp' && telefono === null
      ? { telefono: 'Escribe el celular al que le envías la autorización.' }
      : {}),
    ...(acepta ? {} : { acepta: 'Pregúntale si autoriza y marca la casilla solo si dijo que sí.' }),
  };
}

/** Si lo que se busca puede ser un documento o un celular completo. */
export const esBuscable = (texto: string): boolean =>
  leerTelefono(texto) !== null || documentosPosibles(texto).length > 0;

/** Lo que se buscó y no estaba ya queda escrito al registrar: un nombre en su campo; un número, en el celular o en el documento. */
export function empezarCon(buscado: string): HuespedEscrito {
  const vacio = {
    nombres: '',
    apellidos: '',
    tipoDocumento: '',
    numero: '',
    telefono: '',
  } as const;
  if (buscado === '') return vacio;
  if (!/\p{N}/u.test(buscado)) return { ...vacio, nombres: buscado };
  if (leerTelefono(buscado)) return { ...vacio, telefono: buscado };
  const [unico, otro] = documentosPosibles(buscado);
  return { ...vacio, numero: buscado, tipoDocumento: unico && !otro ? unico.tipo : '' };
}

const DE_LO_LEIDO = ['numero', 'nombres', 'apellidos'] as const;
/** «52.876.345» y «maria» son lo mismo que «52876345» y «María». */
const sinForma = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();

/** Si algo de lo escrito no es de este documento: puede ser otra persona, y no se mezclan. */
export function noEsDe(escrito: HuespedEscrito, leida: DocumentoLeido): boolean {
  const { tipoDocumento } = escrito;
  const mismoNumero = sinForma(escrito.numero) === sinForma(leida.numero);
  if (escrito.numero.trim() !== '' && tipoDocumento !== '' && tipoDocumento !== leida.tipo) {
    return true;
  }
  return DE_LO_LEIDO.some((campo) => {
    const [puesto, visto] = [sinForma(escrito[campo]), sinForma(leida[campo])];
    if (puesto === '' || puesto === visto) return false;
    // La franja corta los nombres largos: con el mismo número, el completo es de la misma persona.
    return !(leida.deFranja && mismoNumero && campo !== 'numero' && puesto.startsWith(visto));
  });
}

/** Los campos que salen del documento leído. */
export const deLoLeido = ({ tipo, numero, nombres, apellidos }: DocumentoLeido) => ({
  ...{ tipoDocumento: tipo, numero },
  ...{ nombres, apellidos },
});

/** El contacto del hotel. La API lo revisa igual. */
export const validarContacto = (contacto: {
  readonly correo: string;
  readonly telefono: string;
}): Campos => ({
  ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacto.correo.trim())
    ? {}
    : { correo: 'Escribe un correo válido, como datos@hotel.com.' }),
  ...(leerTelefono(contacto.telefono)
    ? {}
    : { telefono: 'Escribe los 10 números del teléfono, con el 60 si es fijo.' }),
});
