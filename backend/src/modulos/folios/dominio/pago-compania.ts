/** Lo que la empresa descuenta para pagarlo ella como impuesto: baja lo que debe sin que entre dinero (#101). */
export const RETENCIONES = ['retefuente', 'reteica', 'reteiva'] as const;
export type Retencion = (typeof RETENCIONES)[number];

/** Por qué se anula lo que se anotó de una empresa. */
const DE_LOS_DOS = ['valor-equivocado', 'repetido', 'empresa-equivocada', 'no-recibido'] as const;
export const MOTIVOS_PAGO_COMPANIA = [...DE_LOS_DOS, 'medio-equivocado'] as const;
export const MOTIVOS_RETENCION = [...DE_LOS_DOS, 'impuesto-equivocado'] as const;
export type MotivoPagoCompania = (typeof MOTIVOS_PAGO_COMPANIA)[number];
export type MotivoRetencion = (typeof MOTIVOS_RETENCION)[number];
