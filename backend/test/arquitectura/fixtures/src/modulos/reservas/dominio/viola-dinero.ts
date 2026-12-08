// no-restricted-syntax (dinero): montos con number y parseFloat.
export interface Cargo {
  readonly monto: number;
}

export const leerMonto = (texto: string): Cargo => ({ monto: parseFloat(texto) });
