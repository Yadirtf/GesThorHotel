// argon2-solo-en-identidad: un módulo calcula hashes de contraseñas por su cuenta.
import { hash } from '@node-rs/argon2';

export const hashear = hash;
