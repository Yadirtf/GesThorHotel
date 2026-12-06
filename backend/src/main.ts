import 'reflect-metadata';
import { crearAplicacion } from './arranque/crear-aplicacion';

async function iniciar(): Promise<void> {
  const { app, configuracion } = await crearAplicacion();
  await app.listen(configuracion.puerto, '0.0.0.0');
}

void iniciar();
