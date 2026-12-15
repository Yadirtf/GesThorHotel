// ejecutor-identidad-solo-en-identidad: un módulo abre transacciones sin sede con el ejecutor de identidad.
import { EJECUTOR_IDENTIDAD } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';

export const token = EJECUTOR_IDENTIDAD;
