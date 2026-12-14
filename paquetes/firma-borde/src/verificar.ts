import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { leerCabecera } from './cabecera.js';
import { type PeticionFirmable, textoCanonico, validarPeticion } from './canonico.js';
import { importarClave, secretoValido } from './clave.js';
import { VENTANA_SEGUNDOS } from './constantes.js';

export interface DatosVerificacion {
  /** Secreto vigente primero; durante una rotación, también el anterior. */
  readonly secretos: readonly string[];
  readonly cabecera: string | undefined;
  /** Segundos Unix del momento de la verificación. */
  readonly ahora: number;
  readonly ventanaSegundos?: number;
}

/** Firma válida: el nonce debe registrarse como usado para impedir repeticiones dentro de la ventana. */
export interface FirmaVerificada {
  readonly nonce: string;
  readonly marcaTiempo: number;
  /** Instante desde el que el nonce ya no hace falta recordarlo. */
  readonly venceEn: number;
}

export type RechazoFirma =
  | 'sin-firma'
  | 'formato-invalido'
  | 'fuera-de-ventana'
  | 'peticion-invalida'
  | 'firma-invalida'
  | 'sin-secreto';

/**
 * Verifica la firma en tiempo constante (crypto.subtle.verify). El motivo del rechazo es para los
 * registros; al cliente solo se le responde 401 sin detalle.
 */
export async function verificarPeticion(
  peticion: PeticionFirmable,
  datos: DatosVerificacion,
): Promise<Resultado<FirmaVerificada, RechazoFirma>> {
  const secretos = datos.secretos.filter(secretoValido);
  if (secretos.length === 0) return fallo('sin-secreto');
  if (!datos.cabecera) return fallo('sin-firma');
  const partes = leerCabecera(datos.cabecera);
  if (!partes) return fallo('formato-invalido');
  const ventana = datos.ventanaSegundos ?? VENTANA_SEGUNDOS;
  if (Math.abs(datos.ahora - partes.marcaTiempo) > ventana) return fallo('fuera-de-ventana');
  if (validarPeticion(peticion)) return fallo('peticion-invalida');
  const texto = await textoCanonico(peticion, partes.marcaTiempo, partes.nonce);
  for (const secreto of secretos) {
    const clave = await importarClave(secreto, 'verify');
    if (await crypto.subtle.verify('HMAC', clave, partes.firma, texto)) {
      return exito({
        nonce: partes.nonce,
        marcaTiempo: partes.marcaTiempo,
        venceEn: partes.marcaTiempo + ventana,
      });
    }
  }
  return fallo('firma-invalida');
}
