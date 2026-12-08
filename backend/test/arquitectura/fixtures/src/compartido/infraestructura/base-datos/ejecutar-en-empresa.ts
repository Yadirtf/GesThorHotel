// Válido: base-datos/ es el único lugar donde se fija el contexto de empresa.
export const fijarContexto = "select set_config('app.empresa_id', $1, true)";
