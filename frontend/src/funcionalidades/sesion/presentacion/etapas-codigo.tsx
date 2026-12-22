import { PasoCodigo } from './paso-codigo';
import { PasoCodigosRecuperacion } from './paso-codigos-recuperacion';
import { PasoInscribir } from './paso-inscribir';
import { PasoRecuperacionUsada } from './paso-recuperacion-usada';
import type { Etapa, useEtapasEntrar } from './use-etapas-entrar';

export interface PropiedadesEtapasCodigo {
  readonly etapa: Exclude<Etapa, { tipo: 'personas' | 'pin' | 'contrasena' }>;
  readonly etapas: ReturnType<typeof useEtapasEntrar>;
}

/** Lo que sigue a la contraseña de dueños y administradores: el código de su celular (#62). */
export function EtapasCodigo({ etapa, etapas }: PropiedadesEtapasCodigo) {
  const { volver, reintentar, verificado, activado, abrir } = etapas;
  return etapa.tipo === 'codigo' ? (
    <PasoCodigo
      desafio={etapa.desafio}
      alVerificar={verificado}
      alVolver={volver}
      alReintentar={reintentar}
    />
  ) : etapa.tipo === 'inscribir' ? (
    <PasoInscribir
      desafio={etapa.desafio}
      secreto={etapa.secreto}
      uri={etapa.uri}
      alActivar={(sesion, codigos) => {
        activado(sesion, codigos, etapa.cuenta);
      }}
      alVolver={volver}
      alReintentar={reintentar}
    />
  ) : etapa.tipo === 'codigos' ? (
    <PasoCodigosRecuperacion
      codigos={etapa.codigos}
      cuenta={etapa.cuenta}
      alContinuar={() => {
        abrir(etapa.sesion);
      }}
    />
  ) : (
    <PasoRecuperacionUsada
      restantes={etapa.restantes}
      alContinuar={() => {
        abrir(etapa.sesion);
      }}
    />
  );
}
