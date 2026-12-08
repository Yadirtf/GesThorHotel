import { Pool } from 'pg';
import { fijarContexto } from './ejecutar-en-empresa';

export const crearPool = (): Pool => new Pool({ application_name: fijarContexto });
