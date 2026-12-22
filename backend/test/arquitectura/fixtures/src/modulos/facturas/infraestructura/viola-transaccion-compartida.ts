// transaccion-compartida-solo-con-adr: un par de módulos que el ADR-0014 no autoriza.
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';

export const prestada = compartir;
