declare const marca: unique symbol;

/**
 * La transacción en curso de otro módulo, opaca: solo se pasa a un puerto público que debe leer o retener lo suyo en
 * la misma unidad (ADR-0014). La infraestructura la abre con `recibir`; aquí no se puede usar para nada más.
 */
export interface TransaccionAbierta {
  readonly [marca]: 'TransaccionAbierta';
}
