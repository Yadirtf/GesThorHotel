// eventos-solo-por-api: un módulo usa el despachador en vez de registrarEventos.
import { DespachadorOutbox } from '../../../compartido/infraestructura/eventos/despachador-outbox';

export const despachador = DespachadorOutbox;
