import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { AutenticarAcceso } from '../aplicacion/autenticar-acceso';
import { CerrarSesion } from '../aplicacion/cerrar-sesion';
import { EntrarConPin } from '../aplicacion/entrar-con-pin';
import { GestionarDispositivos } from '../aplicacion/gestionar-dispositivos';
import { GestionarMiPin } from '../aplicacion/gestionar-mi-pin';
import { FIRMADOR_TOKENS, type FirmadorTokens } from '../aplicacion/puertos/firmador';
import { HASHEADOR, type Hasheador } from '../aplicacion/puertos/hasheador';
import type { GeneradorSecretos } from '../aplicacion/puertos/secretos';
import { REPOSITORIO_SESIONES, type RepositorioSesiones } from '../aplicacion/puertos/sesiones';
import { RenovarSesion } from '../aplicacion/renovar-sesion';
import type { RepositoriosIdentidad } from './componer-sesiones';

/** Lo que pasa con una sesión ya abierta (#59) y los dispositivos compartidos donde se abre (#203, #66). */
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
      inject: [FIRMADOR_TOKENS, repositorios],
      useFactory: (
        firmador: FirmadorTokens | null,
        { sesiones, soportes }: RepositoriosIdentidad,
      ) => new AutenticarAcceso(firmador, sesiones, soportes),
    },
    {
      provide: GestionarDispositivos,
      inject: [repositorios],
      useFactory: (r: RepositoriosIdentidad) => new GestionarDispositivos(r.dispositivos, secretos),
    },
    {
      provide: EntrarConPin,
      inject: [repositorios, HASHEADOR, FIRMADOR_TOKENS, RELOJ],
      useFactory: (
        { pines }: RepositoriosIdentidad,
        hasheador: Hasheador,
        firmador: FirmadorTokens | null,
        reloj: Reloj,
      ) => new EntrarConPin({ pines, hasheador, firmador, secretos, reloj }),
    },
    {
      provide: GestionarMiPin,
      inject: [repositorios, HASHEADOR, RELOJ],
      useFactory: (r: RepositoriosIdentidad, hasheador: Hasheador, reloj: Reloj) =>
        new GestionarMiPin(r.pines, hasheador, r.frenos, reloj),
    },
  ];
}
