import { type Resultado, exito, fallo } from '@gesthor/dominio';
import {
  type DispositivoInscrito,
  type ErrorDispositivo,
  erroresDispositivo,
  leerNombreDispositivo,
} from '../dominio/dispositivo-inscrito';
import type { ContextoSede, RepositorioDispositivos } from './puertos/dispositivos';
import type { GeneradorSecretos } from './puertos/secretos';

/** El token va solo a la cookie del navegador que se inscribe. */
export interface Inscripcion {
  readonly id: string;
  readonly token: string;
  readonly venceEn: Date;
}

const RECHAZOS = {
  'sin-permiso': erroresDispositivo.sinPermiso,
  tope: erroresDispositivo.tope,
  'nombre-repetido': erroresDispositivo.nombreRepetido,
} as const;

/**
 * Los dispositivos que el personal comparte en una sede (#203): quien la administra marca el que tiene delante, ve
 * los marcados y los quita. Toda sesión que se abra en uno se cierra tras 15 minutos sin uso.
 */
export class GestionarDispositivos {
  constructor(
    private readonly dispositivos: RepositorioDispositivos,
    private readonly secretos: GeneradorSecretos,
  ) {}

  async inscribir(
    ctx: ContextoSede,
    nombreEscrito: string,
    tokenAnterior: string | null,
  ): Promise<Resultado<Inscripcion, ErrorDispositivo>> {
    const nombre = leerNombreDispositivo(nombreEscrito);
    if (!nombre.ok) return nombre;
    const token = this.secretos.refresh();
    const r = await this.dispositivos.inscribir(ctx, {
      nombre: nombre.valor,
      token,
      tokenAnterior,
    });
    if (r.resultado !== 'ok') return fallo(RECHAZOS[r.resultado]());
    return exito({ id: r.id, token, venceEn: r.venceEn });
  }

  deSede(ctx: ContextoSede, tokenActual: string | null): Promise<readonly DispositivoInscrito[]> {
    return this.dispositivos.deSede(ctx, tokenActual);
  }

  async quitar(
    ctx: ContextoSede,
    dispositivoId: string,
  ): Promise<Resultado<void, ErrorDispositivo>> {
    const quitado = await this.dispositivos.revocar(ctx, dispositivoId);
    return quitado ? exito(undefined) : fallo(erroresDispositivo.noEncontrado());
  }
}
