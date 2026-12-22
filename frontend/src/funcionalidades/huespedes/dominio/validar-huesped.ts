import {
  documentosPosibles,
  exito,
  fallo,
  leerDocumento,
  leerTelefono,
  type Resultado,
  type TipoDocumento,
} from '@gesthor/dominio';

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
  if (numero.trim() === '') return {};
  if (tipoDocumento === '') return { 'documento.tipo': 'Elige el tipo de documento.' };
  return leerDocumento(tipoDocumento, numero)
    ? {}
    : { 'documento.numero': 'Revisa el número: no corresponde a ese tipo de documento.' };
}

/** Los datos del huésped. La API vuelve a revisarlos: aquí se marca todo de una vez. */
export function validarHuesped(
  escrito: HuespedEscrito,
  { conDocumento = false }: { readonly conDocumento?: boolean } = {},
): Resultado<DatosHuesped, Campos> {
  const { nombres, tipoDocumento } = escrito;
  const [apellidos, numero, telefono] = [escrito.apellidos, escrito.numero, escrito.telefono].map(
    vacioANull,
  ) as [string | null, string | null, string | null];
  const errores: Campos = {
    ...(ALGUNA_LETRA.test(nombres)
      ? {}
      : { nombres: 'Escribe los nombres como aparecen en el documento.' }),
    ...(apellidos !== null && !ALGUNA_LETRA.test(apellidos)
      ? { apellidos: 'Escribe los apellidos como aparecen en el documento.' }
      : {}),
    ...errorDocumento(escrito),
    ...(telefono !== null && !leerTelefono(telefono) ? { telefono: TELEFONO } : {}),
    ...(numero === null && telefono === null && !conDocumento
      ? {
          'documento.numero':
            'Escribe el documento o el celular: sin uno no podrás encontrarlo después.',
        }
      : {}),
  };
  if (Object.keys(errores).length > 0) return fallo(errores);
  return exito({
    nombres: nombres.trim(),
    apellidos,
    telefono,
    documento: numero === null || tipoDocumento === '' ? null : { tipo: tipoDocumento, numero },
  });
}

/** Sin un sí a cada pregunta no se guarda nada (Ley 1581). */
export function validarPermiso({ canal, acepta }: PermisoEscrito, telefono: string | null): Campos {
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

/** Lo que se buscó y no estaba ya queda escrito al registrar: en el celular si lo parece, si no en el documento. */
export function empezarCon(buscado: string): HuespedEscrito {
  const vacio = {
    nombres: '',
    apellidos: '',
    tipoDocumento: '',
    numero: '',
    telefono: '',
  } as const;
  if (buscado === '') return vacio;
  if (leerTelefono(buscado)) return { ...vacio, telefono: buscado };
  const [unico, otro] = documentosPosibles(buscado);
  return { ...vacio, numero: buscado, tipoDocumento: unico && !otro ? unico.tipo : '' };
}
