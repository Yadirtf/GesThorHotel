import { Link, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';

import { ConPermisoTarifas } from '@/funcionalidades/tarifas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo, type PropiedadesPantallaTrabajo } from './pantalla-trabajo';
import { useSalidaConAviso } from './use-salida-con-aviso';

/** Marco de las pantallas de tarifas: con sesión, sede y permiso para definir precios. */
export function PantallaTarifas({ children, ...marco }: PropiedadesPantallaTrabajo) {
  return (
    <PantallaTrabajo {...marco}>
      {(acceso) => (
        <ConPermisoTarifas
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          {children(acceso)}
        </ConPermisoTarifas>
      )}
    </PantallaTrabajo>
  );
}

/** Un formulario de tarifas: pregunta antes de perder lo escrito y, al guardar, vuelve a la lista con lo hecho. */
export function useFormularioDeTarifas() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  const alTerminar = useCallback(
    (hecho?: string) =>
      void navegar({
        to: '/tarifas',
        state: hecho ? { tarifasHecho: hecho } : {},
        ignoreBlocker: true,
      }),
    [navegar],
  );
  return { alPendiente, alTerminar };
}
