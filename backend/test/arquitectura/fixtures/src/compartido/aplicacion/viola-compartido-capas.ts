// compartido-capas-(infraestructura|presentacion): una capa interna importa infraestructura.
import { ahora } from '../infraestructura/reloj';

export const hoy = ahora;
