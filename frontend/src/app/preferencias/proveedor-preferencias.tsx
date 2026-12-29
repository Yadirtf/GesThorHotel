import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { useAtributoDocumento } from './use-atributo-documento';

type Tema = 'claro' | 'oscuro';
type Densidad = 'estandar' | 'guiada';

interface Preferencias {
  readonly tema: Tema;
  readonly setTema: (tema: Tema) => void;
  readonly densidad: Densidad;
  readonly setDensidad: (densidad: Densidad) => void;
}

const ContextoPreferencias = createContext<Preferencias | null>(null);

/** Arranca con el tema del sistema operativo; el usuario puede cambiarlo para el turno de noche. */
function temaDelSistema(): Tema {
  // jsdom y navegadores muy viejos no tienen matchMedia.
  if (typeof globalThis.matchMedia !== 'function') return 'claro';
  return globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

/** Vive en la raíz: los botones están en la barra o en la hoja del menú, que se desmonta al cerrarla. */
export function ProveedorPreferencias({ children }: { readonly children: ReactNode }) {
  const [tema, setTema] = useAtributoDocumento<Tema>('tema', temaDelSistema);
  const [densidad, setDensidad] = useAtributoDocumento<Densidad>('densidad', () => 'estandar');
  useEffect(() => {
    // La barra del celular con la app instalada, del color del fondo.
    const fondo = getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim();
    if (fondo) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fondo);
  }, [tema]);
  return (
    <ContextoPreferencias value={{ tema, setTema, densidad, setDensidad }}>
      {children}
    </ContextoPreferencias>
  );
}

export function usePreferencias(): Preferencias {
  const preferencias = useContext(ContextoPreferencias);
  if (!preferencias) throw new Error('Falta <ProveedorPreferencias> en la raíz.');
  return preferencias;
}
