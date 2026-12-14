/**
 * Recuerda los nonces de firmas válidas hasta que vencen, para rechazar repeticiones.
 * Devuelve false si el nonce ya se había usado.
 */
export interface RegistroNonces {
  registrarSiNuevo(nonce: string, venceEn: number, ahora: number): Promise<boolean>;
}

/**
 * Registro en memoria del proceso. Solo se llena con firmas válidas (hace falta el secreto), así que
 * el tope protege de un cliente legítimo desbocado, no de un atacante. Con varias instancias se
 * reemplaza por uno compartido (Redis o Durable Object) detrás del mismo puerto.
 */
export class RegistroNoncesEnMemoria implements RegistroNonces {
  private readonly vencimientos = new Map<string, number>();

  constructor(private readonly maximo = 100_000) {}

  registrarSiNuevo(nonce: string, venceEn: number, ahora: number): Promise<boolean> {
    this.purgar(ahora);
    if (this.vencimientos.has(nonce)) return Promise.resolve(false);
    // Lleno de nonces vigentes: rechazar es más seguro que olvidar uno y permitir su repetición.
    if (this.vencimientos.size >= this.maximo) return Promise.resolve(false);
    this.vencimientos.set(nonce, venceEn);
    return Promise.resolve(true);
  }

  private purgar(ahora: number): void {
    for (const [nonce, venceEn] of this.vencimientos) {
      if (venceEn < ahora) this.vencimientos.delete(nonce);
    }
  }
}
