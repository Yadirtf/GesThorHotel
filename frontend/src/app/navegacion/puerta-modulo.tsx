import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import type { EntradaMenu } from '@/compartido/composicion';
import { ConModulo, type AccesoListo } from '@/funcionalidades/acceso';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';

/** La entrada del menú que contiene esa ruta. La más larga: /habitaciones/limpieza puede ser de otro módulo. */
export const entradaDe = (
  entradas: readonly EntradaMenu[],
  ruta: string,
): EntradaMenu | undefined =>
  entradas
    .filter((e) => ruta === e.ruta || ruta.startsWith(`${e.ruta}/`))
    .toSorted((a, b) => b.ruta.length - a.ruta.length)[0];

/**
 * La pantalla en `ruta` es de la entrada del menú que la contiene, así que su módulo se exige sin que cada ruta lo
 * repita. Sin el permiso pasa de largo: la pantalla explica a quién pedirlo, y la API ni siquiera le dice a esa
 * persona qué módulos hay.
 */
export function PuertaModulo({
  entradas,
  ruta,
  acceso,
  escribe,
  children,
}: {
  readonly entradas: readonly EntradaMenu[];
  readonly ruta: string;
  readonly acceso: AccesoListo;
  readonly escribe: boolean;
  readonly children: ReactNode;
}) {
  const entrada = entradaDe(entradas, ruta);
  const abre =
    entrada &&
    [entrada.permiso, entrada.tambienCon?.permiso].some(
      (permiso) => permiso && acceso.puede(permiso),
    );
  if (!abre) return children;
  return (
    <ConModulo
      acceso={acceso}
      modulo={entrada.modulo}
      nombre={entrada.texto}
      icono={entrada.icono}
      escribe={escribe}
      enlaceInicio={
        <Link to="/" className={clasesEnlaceSecundario}>
          Ir a Inicio
        </Link>
      }
      enlaceVer={
        <Link to={entrada.ruta} className={clasesEnlaceSecundario}>
          Ver {entrada.texto}
        </Link>
      }
    >
      {children}
    </ConModulo>
  );
}
