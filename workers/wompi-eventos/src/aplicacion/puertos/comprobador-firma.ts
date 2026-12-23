export interface ComprobadorFirma {
  /** ¿`checksum` es la firma de ese texto con el secreto de eventos? En tiempo constante. */
  esDeWompi(texto: string, checksum: string): Promise<boolean>;
}
