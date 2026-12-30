/** Lo que una empresa puede descontar al pagarle al hotel. */
export const RETENCIONES = ['retefuente', 'reteica', 'reteiva'] as const;
export type Retencion = (typeof RETENCIONES)[number];

export const TEXTO_RETENCION: Readonly<Record<Retencion, string>> = {
  retefuente: 'Retefuente',
  reteica: 'ReteICA',
  reteiva: 'ReteIVA',
};
