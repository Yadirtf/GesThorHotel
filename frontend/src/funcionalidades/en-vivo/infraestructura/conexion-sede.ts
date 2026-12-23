import { z } from 'zod';

import type { OyenteEnVivo } from '../aplicacion/puertos/canal-en-vivo';
import { esperaParaVolver } from '../dominio/reintento';
import { TEMAS_EN_VIVO } from '../dominio/tema';

export type SocketEnVivo = Pick<WebSocket, 'send' | 'close' | 'onopen' | 'onmessage' | 'onclose'>;

export interface DependenciasConexion {
  readonly abrirSocket: () => SocketEnVivo;
  readonly tokenAcceso: () => string | null;
  readonly azar: () => number;
}

const esquemaMensaje = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('lista') }),
  z.object({ tipo: z.literal('cambio'), tema: z.enum(TEMAS_EN_VIVO) }),
]);
const SIN_ABRIR = 1006;

function leer(datos: unknown): z.infer<typeof esquemaMensaje> | null {
  if (typeof datos !== 'string') return null;
  try {
    return esquemaMensaje.safeParse(JSON.parse(datos)).data ?? null;
  } catch {
    return null;
  }
}

/** Una sola conexión para todo lo que mire esa sede en la pestaña. */
export class ConexionSede {
  private readonly oyentes = new Set<OyenteEnVivo>();
  private socket: SocketEnVivo | null = null;
  private reintento: ReturnType<typeof setTimeout> | undefined;
  private fallosSeguidos = 0;
  private conectada = false;

  constructor(
    private readonly sedeId: string,
    private readonly dependencias: DependenciasConexion,
  ) {}

  get sinOyentes(): boolean {
    return this.oyentes.size === 0;
  }

  sumar(oyente: OyenteEnVivo): void {
    this.oyentes.add(oyente);
    if (this.conectada) oyente.alConectar(true);
    if (!this.socket && this.reintento === undefined) this.abrir();
  }

  quitar(oyente: OyenteEnVivo): void {
    this.oyentes.delete(oyente);
  }

  cerrar(): void {
    clearTimeout(this.reintento);
    this.reintento = undefined;
    this.soltar()?.close();
  }

  private abrir(): void {
    this.reintento = undefined;
    const { abrirSocket, tokenAcceso } = this.dependencias;
    // Mientras se recupera la sesión no hay token: se vuelve a intentar como si no hubiera abierto.
    if (tokenAcceso() === null) {
      this.volver(SIN_ABRIR);
      return;
    }
    let socket: SocketEnVivo;
    try {
      socket = abrirSocket();
    } catch {
      this.volver(SIN_ABRIR);
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      // Va en el primer mensaje y no en la dirección, que queda en los registros del camino.
      socket.send(JSON.stringify({ token: tokenAcceso() ?? '', sedeId: this.sedeId }));
    };
    socket.onmessage = ({ data }: MessageEvent<unknown>) => {
      const mensaje = leer(data);
      if (mensaje?.tipo === 'lista') {
        this.fallosSeguidos = 0;
        this.decirConectada(true);
      } else if (mensaje) {
        for (const oyente of this.oyentes) oyente.alCambiar(mensaje.tema);
      }
    };
    socket.onclose = ({ code }) => {
      this.soltar();
      this.volver(code);
    };
  }

  private volver(codigo: number): void {
    const espera = esperaParaVolver(codigo, this.fallosSeguidos, this.dependencias.azar);
    this.fallosSeguidos += 1;
    if (espera === null) return;
    this.reintento = setTimeout(() => {
      this.abrir();
    }, espera);
  }

  /** Deja de oírla: lo que llegue después ya no cuenta. */
  private soltar(): SocketEnVivo | null {
    const { socket } = this;
    this.socket = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
    }
    this.decirConectada(false);
    return socket;
  }

  private decirConectada(conectada: boolean): void {
    if (this.conectada === conectada) return;
    this.conectada = conectada;
    for (const oyente of this.oyentes) oyente.alConectar(conectada);
  }
}
