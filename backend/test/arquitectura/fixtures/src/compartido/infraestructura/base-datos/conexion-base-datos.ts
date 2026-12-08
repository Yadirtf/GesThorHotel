import { Pool } from 'pg';
// Se importa para que ejecutar-en-empresa.ts no quede huérfano en el fixture.
import { fijarContexto } from './ejecutar-en-empresa';

export const consultaContexto = fijarContexto;
export const crearPool = (): Pool => new Pool();
