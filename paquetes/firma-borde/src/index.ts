// API pública de la firma entre Workers de borde y núcleo (ADR-0010). Sin dependencias de plataforma:
// usa Web Crypto, igual en Node 22 y en Cloudflare Workers.
export { CABECERA_FIRMA, VENTANA_SEGUNDOS, BYTES_MAXIMOS_CUERPO } from './constantes.js';
export { SERVICIO_VALIDO } from './cabecera.js';
export { type PeticionFirmable } from './canonico.js';
export { derivarLlaveDeServicio } from './clave.js';
export { type DatosFirma, type ErrorFirma, firmarPeticion } from './firmar.js';
export {
  type DatosVerificacion,
  type FirmaVerificada,
  type RechazoFirma,
  verificarPeticion,
} from './verificar.js';
export { RegistroNoncesEnMemoria, type RegistroNonces } from './registro-nonces.js';
