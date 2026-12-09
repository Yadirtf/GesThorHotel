/** El manejador falló: la cola reintenta con espera creciente. */
export class FalloAlProcesarEntrega extends Error {
  constructor(readonly manejador: string) {
    super(`Falló el manejador ${manejador}`);
    this.name = 'FalloAlProcesarEntrega';
  }
}

/** El manejador agotó sus intentos (contados en la base): la entrega quedó abandonada. */
export class EntregaAbandonada extends Error {
  constructor() {
    super('La entrega agotó sus intentos y quedó abandonada');
    this.name = 'EntregaAbandonada';
  }
}

/**
 * Aún no se puede ejecutar y se reintenta sin llamar a nadie: la entrega no está confirmada en la base,
 * otro trabajo la está ejecutando, o esta instancia no conoce al manejador (p. ej. la versión anterior
 * durante un despliegue).
 */
export class EntregaNoDisponible extends Error {
  constructor(readonly motivo: 'sin-confirmar' | 'ocupada' | 'sin-manejador') {
    super(`Entrega no disponible: ${motivo}`);
    this.name = 'EntregaNoDisponible';
  }
}
