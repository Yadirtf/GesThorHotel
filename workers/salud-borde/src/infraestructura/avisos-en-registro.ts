import { type Registro } from '@gesthor/borde';
import { type AvisosConexion } from '../aplicacion/puertos/avisos-conexion.js';
import { type ComprobacionConexion, conexionSana } from '../dominio/conexion-nucleo.js';

/** Un fallo se registra como error: Workers Observability alerta sobre ese nivel. */
export class AvisosEnRegistro implements AvisosConexion {
  constructor(private readonly registro: Registro) {}

  informar(comprobacion: ComprobacionConexion): void {
    const sana = conexionSana(comprobacion);
    this.registro.escribir(
      sana ? 'info' : 'error',
      sana ? 'Núcleo conectado' : 'Núcleo no conectado',
      {
        estado: comprobacion.estado,
        duracionMs: comprobacion.duracionMs,
      },
    );
  }
}
