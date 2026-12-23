import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { z } from 'zod';
import type { AvisoCambio, CanalAvisos } from '../../aplicacion/puertos/avisos';
import { TEMAS_AVISO } from '../../dominio/temas-de-evento';
import type { CanalLocal } from './canal-local';

const CANAL = 'gesthor:avisos:v1';
const TAMANO_MAXIMO = 1_024;

/** Lo que llega de Redis no se cree a ciegas: si no tiene esta forma exacta, se ignora. */
const esquema = z.strictObject({
  origen: z.uuid(),
  empresaId: z.uuid(),
  sedeId: z.uuid(),
  temas: z.array(z.enum(TEMAS_AVISO)).min(1).max(TEMAS_AVISO.length),
});

function leer(texto: string): z.infer<typeof esquema> | null {
  if (texto.length > TAMANO_MAXIMO) return null;
  try {
    return esquema.safeParse(JSON.parse(texto)).data ?? null;
  } catch {
    return null;
  }
}

/**
 * Lleva los avisos a las demás instancias por Redis. En esta se reparten sin pasar por él: si Redis se cae, los
 * equipos conectados aquí siguen al día y los de otra instancia se enteran al releer (ADR-0023).
 */
export class CanalRedis implements CanalAvisos {
  private readonly origen = randomUUID();
  private readonly emisor: Redis;
  private readonly receptor: Redis;

  constructor(
    urlRedis: string,
    private readonly local: CanalLocal,
    avisar: (mensaje: string) => void,
  ) {
    this.emisor = new Redis(urlRedis, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
    this.receptor = new Redis(urlRedis, { maxRetriesPerRequest: null });
    // ioredis reintenta cada dos segundos: se dice al caer y al volver, no en cada intento.
    let caido = false;
    this.emisor.on('error', () => {
      if (!caido) avisar('Redis de los avisos no responde');
      caido = true;
    });
    this.emisor.on('ready', () => {
      if (caido) avisar('Redis de los avisos volvió');
      caido = false;
    });
    this.receptor.on('error', () => undefined); // ya lo dice el emisor
    this.receptor.on('message', (_canal: string, texto: string) => this.recibir(texto));
    // Al volver la conexión, ioredis se suscribe de nuevo solo.
    this.receptor.subscribe(CANAL).catch(() => undefined);
  }

  publicar(aviso: AvisoCambio): void {
    this.local.publicar(aviso);
    const { empresaId, sedeId, temas } = aviso;
    const texto = JSON.stringify({ origen: this.origen, empresaId, sedeId, temas });
    this.emisor.publish(CANAL, texto).catch(() => undefined);
  }

  escuchar(oyente: (aviso: AvisoCambio) => void): () => void {
    return this.local.escuchar(oyente);
  }

  cerrar(): void {
    this.receptor.disconnect();
    this.emisor.disconnect();
  }

  private recibir(texto: string): void {
    const recibido = leer(texto);
    if (!recibido || recibido.origen === this.origen) return;
    const { empresaId, sedeId, temas } = recibido;
    this.local.publicar({ empresaId, sedeId, temas });
  }
}
