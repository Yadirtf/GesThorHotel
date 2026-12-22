import type { Consulta, Respuesta } from '../../dominio/actividad';

/** El registro de actividad de la empresa en la API: solo se lee. */
export interface ServicioActividad {
  readonly consultar: (consulta: Consulta) => Respuesta;
}
