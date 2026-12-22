// cifrado-solo-tras-puerto: un módulo cifra por su cuenta, sin su puerto.
import { cifrar } from '../../../compartido/infraestructura/cifrado/aes-gcm-con-llaves';

export const guardar = cifrar;
