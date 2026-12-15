import { BotonAlternar } from './boton-alternar';
import { useAtributoDocumento } from './use-atributo-documento';

type Tema = 'claro' | 'oscuro';

/** Arranca con el tema del sistema operativo; el usuario puede cambiarlo para el turno de noche. */
function temaDelSistema(): Tema {
  // jsdom y navegadores muy viejos no tienen matchMedia.
  if (typeof globalThis.matchMedia !== 'function') return 'claro';
  return globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

export function SelectorTema() {
  const [tema, setTema] = useAtributoDocumento<Tema>('tema', temaDelSistema);
  const oscuro = tema === 'oscuro';
  return (
    <BotonAlternar
      activo={oscuro}
      icono={oscuro ? 'luna' : 'sol'}
      alAlternar={() => {
        setTema(oscuro ? 'claro' : 'oscuro');
      }}
    >
      Modo oscuro
    </BotonAlternar>
  );
}
