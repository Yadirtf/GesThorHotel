// Viola: la presentación recibe dependencias inyectadas; no usa el contrato de composición.
import { definirFuncionalidad } from '../../../compartido/composicion/definir-funcionalidad';

export const descriptor = definirFuncionalidad('reservas');
