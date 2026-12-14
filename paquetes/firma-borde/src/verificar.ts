import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { leerCabecera } from './cabecera.js';
import { type PeticionFirmable, textoCanonico, validarPeticion } from './canonico.js';
import { importarClave, secretoValido } from './clave.js';
import { VENTANA_SEGUNDOS } from './constantes.js';

export interface DatosVerificacion {
  /** Quien verifica: la firma debe ir dirigida a este servicio. */
  readonly destino: string;
  /**
   * Llaves con las que se acepta a un emisor (vigente primero; durante una rotación, también la
   * anterior). Lista vacía: ese emisor no está permitido aquí.
   */
  readonly llavesDe: (emisor: string) => Promise<readonly string[]> | readonly string[];
  readonly cabecera: string | undefined;
  /** Segundos Unix del momento de la verificación. */
  readonly ahora: number;
  readonly ventanaSegundos?: number;
}

/** Firma válida: el nonce debe registrarse como usado para impedir repeticiones dentro de la ventana. */
export interface FirmaVerificada {
  readonly emisor: string;
  readonly nonce: string;
  readonly marcaTiempo: number;
  /** Instante desde el que el nonce ya no hace falta recordarlo. */
  readonly venceEn: number;
}

export type RechazoFirma =
  | 'sin-firma'
  | 'formato-invalido'
  | 'emisor-no-permitido'
  | 'fuera-de-ventana'
  | 'peticion-invalida'
  | 'firma-invalida';

/**
 * Verifica la firma en tiempo constante (crypto.subtle.verify). El motivo del rechazo es para los
 * registros; al cliente solo se le responde 401 sin detalle.
 */
export async function verificarPeticion(
  peticion: PeticionFirmable,
  datos: DatosVerificacion,
): Promise<Resultado<FirmaVerificada, RechazoFirma>> {
  if (!datos.cabecera) return fallo('sin-firma');
  const partes = leerCabecera(datos.cabecera);
  if (!partes) return fallo('formato-invalido');
  const llaves = (await datos.llavesDe(partes.emisor)).filter(secretoValido);
  if (llaves.length === 0) return fallo('emisor-no-permitido');
  const ventana = datos.ventanaSegundos ?? VENTANA_SEGUNDOS;
  if (Math.abs(datos.ahora - partes.marcaTiempo) > ventana) return fallo('fuera-de-ventana');
  if (validarPeticion(peticion)) return fallo('peticion-invalida');
  const sobre = { ...partes, destino: datos.destino };
  const texto = await textoCanonico(peticion, sobre);
  for (const llave of llaves) {
    const clave = await importarClave(llave, 'verify');
    if (await crypto.subtle.verify('HMAC', clave, partes.firma, texto)) {
      const { emisor, nonce, marcaTiempo } = partes;
      return exito({ emisor, nonce, marcaTiempo, venceEn: marcaTiempo + ventana });
    }
  }
  return fallo('firma-invalida');
}
