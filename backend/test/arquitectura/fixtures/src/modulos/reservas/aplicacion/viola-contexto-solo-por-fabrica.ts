// contexto-solo-por-fabrica: un módulo arma su contexto a mano y puede olvidar la solo lectura.
import { crearContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';

export const contexto = crearContextoEmpresa;
