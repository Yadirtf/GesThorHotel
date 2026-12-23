/** Lo que hay que poder ver en los registros. Nunca datos de quien paga. */
export interface AvisosDeEntrega {
  entregado(transaccionId: string, respuesta: string, intentos: number): void;
  /** Se acabó el plazo: alguien debe revisar ese pago. */
  abandonado(transaccionId: string, intentos: number): void;
}

export type MotivoRechazo = 'forma' | 'propiedades' | 'firma';

export interface AvisosDeRecepcion {
  rechazado(motivo: MotivoRechazo): void;
  /** Viene de Wompi pero su firma no cubre la transacción: cambió el formato y se están perdiendo pagos. */
  ilegible(): void;
}
