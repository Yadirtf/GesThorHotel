// Dinero nunca con number ni parseFloat: se usa Dinero (bigint en centavos).

/** Nombres que representan dinero: nunca pueden tiparse como number. */
const NOMBRES_DINERO =
  '/^(monto|precio|valor|total|saldo|tarifa|subtotal|impuesto|abono|anticipo)/i';
export const REGLAS_DINERO = [
  `TSPropertySignature[key.name=${NOMBRES_DINERO}] TSNumberKeyword`,
  `PropertyDefinition[key.name=${NOMBRES_DINERO}] TSNumberKeyword`,
  `Identifier[name=${NOMBRES_DINERO}] > TSTypeAnnotation > TSNumberKeyword`,
  `TSParameterProperty Identifier[name=${NOMBRES_DINERO}] TSNumberKeyword`,
].map((selector) => ({
  selector,
  message: 'El dinero se representa con Dinero (bigint en centavos), nunca con number.',
}));
export const REGLA_PARSE_FLOAT = {
  selector: 'CallExpression[callee.name="parseFloat"]',
  message: 'parseFloat pierde precisión; para dinero usa Dinero.',
};
