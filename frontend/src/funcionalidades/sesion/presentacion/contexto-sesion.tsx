import { createContext, useContext, type ReactNode } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { CredencialesEntrada, ErrorSesion, Perfil } from '../dominio/sesion';
import type { Resultado } from '@gesthor/dominio';
import { useEstadoSesion } from './use-estado-sesion';

/** Casos de uso que la funcionalidad recibe ya construidos desde app/. */
export interface DependenciasSesion {
  readonly casos: CasosSesion;
}

/**
 * - comprobando: al abrir la app, mientras se intenta recuperar la sesión con la cookie.
 * - anonima: nadie ha entrado en esta pestaña (o la sesión terminó).
 * - activa: hay sesión y se renueva sola antes de vencer.
 */
export type Sesion =
  | { readonly estado: 'comprobando' }
  | { readonly estado: 'anonima'; readonly terminada: boolean }
  | { readonly estado: 'activa'; readonly perfil: Perfil };

export interface ValorSesion {
  readonly sesion: Sesion;
  readonly entrar: (credenciales: CredencialesEntrada) => Promise<Resultado<Perfil, ErrorSesion>>;
  readonly salir: () => Promise<Resultado<void, ErrorSesion>>;
}

const ContextoSesion = createContext<ValorSesion | null>(null);

export interface PropiedadesProveedorSesion {
  readonly dependencias: DependenciasSesion;
  readonly children: ReactNode;
}

/** Punto de inyección y dueño del estado de la sesión de toda la app. */
export function ProveedorSesion({ dependencias, children }: PropiedadesProveedorSesion) {
  return <ContextoSesion value={useEstadoSesion(dependencias.casos)}>{children}</ContextoSesion>;
}

export function useSesion(): ValorSesion {
  const valor = useContext(ContextoSesion);
  if (!valor) throw new Error('Falta <ProveedorSesion>: inyecta los casos de uso desde app/.');
  return valor;
}
