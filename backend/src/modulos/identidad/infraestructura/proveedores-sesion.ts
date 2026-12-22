import type { Provider } from '@nestjs/common';
import { AutenticarAcceso } from '../aplicacion/autenticar-acceso';
import { CerrarSesion } from '../aplicacion/cerrar-sesion';
import { GestionarDispositivos } from '../aplicacion/gestionar-dispositivos';
import { FIRMADOR_TOKENS, type FirmadorTokens } from '../aplicacion/puertos/firmador';
import type { GeneradorSecretos } from '../aplicacion/puertos/secretos';
import { REPOSITORIO_SESIONES, type RepositorioSesiones } from '../aplicacion/puertos/sesiones';
import { RenovarSesion } from '../aplicacion/renovar-sesion';
import type { RepositoriosIdentidad } from './componer-sesiones';

/** Lo que pasa con una sesión ya abierta (#59) y los dispositivos compartidos donde se abre (#203). */
export function proveedoresSesion(repositorios: symbol, secretos: GeneradorSecretos): Provider[] {
  return [
    {
      provide: RenovarSesion,
      inject: [REPOSITORIO_SESIONES, FIRMADOR_TOKENS],
      useFactory: (sesiones: RepositorioSesiones, firmador: FirmadorTokens | null) =>
        new RenovarSesion(sesiones, firmador, secretos),
    },
    {
      provide: CerrarSesion,
      inject: [REPOSITORIO_SESIONES],
      useFactory: (sesiones: RepositorioSesiones) => new CerrarSesion(sesiones),
    },
    {
      provide: AutenticarAcceso,
      inject: [FIRMADOR_TOKENS, REPOSITORIO_SESIONES],
      useFactory: (firmador: FirmadorTokens | null, sesiones: RepositorioSesiones) =>
        new AutenticarAcceso(firmador, sesiones),
    },
    {
      provide: GestionarDispositivos,
      inject: [repositorios],
      useFactory: (r: RepositoriosIdentidad) => new GestionarDispositivos(r.dispositivos, secretos),
    },
  ];
}
