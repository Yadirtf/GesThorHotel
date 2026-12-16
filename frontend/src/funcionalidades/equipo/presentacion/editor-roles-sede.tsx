import { useId } from 'react';

import { ETIQUETA_ROL, esRolSede, RESUMEN_ROL, type RolSede } from '@/compartido/dominio/roles';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { ErrorCampo } from '@/compartido/ui/partes-campo';
import type { SedeAcceso } from '@/funcionalidades/acceso';

import type { RolesPorSede } from '../dominio/alcance';

export interface PropiedadesEditorRolesSede {
  readonly sedes: readonly SedeAcceso[];
  readonly roles: readonly RolSede[];
  readonly valores: RolesPorSede;
  readonly alCambiar: (valores: RolesPorSede) => void;
  readonly error?: string | undefined;
  readonly deshabilitado?: boolean;
  /** Si la tarjeta ya lleva el título «Rol en cada sede», la leyenda queda solo para el lector de pantalla. */
  readonly leyendaOculta?: boolean;
}

/**
 * Un selector por sede: «Sin acceso» o el rol que tendrá ahí. Debajo, en una línea, qué hace ese rol, para
 * elegir sin tener que preguntar. Solo ofrece los roles que quien edita puede dar.
 */
export function EditorRolesSede({
  sedes,
  roles,
  valores,
  alCambiar,
  error,
  deshabilitado = false,
  leyendaOculta = false,
}: PropiedadesEditorRolesSede) {
  const idError = useId();
  const opciones = roles.map((rol) => ({ valor: rol, texto: ETIQUETA_ROL[rol] }));
  return (
    <fieldset className="space-y-4" aria-describedby={error ? idError : undefined}>
      <legend className={leyendaOculta ? 'sr-only' : 'mb-2 font-semibold text-texto'}>
        Rol en cada sede
      </legend>
      {sedes.map((sede) => {
        const actual = valores[sede.sedeId] ?? '';
        return (
          <CampoSeleccion
            key={sede.sedeId}
            etiqueta={sede.nombre}
            indicacion="Sin acceso"
            opciones={opciones}
            value={actual}
            disabled={deshabilitado}
            ayudaViva
            ayuda={actual === '' ? 'No podrá entrar a esta sede' : RESUMEN_ROL[actual]}
            onChange={(evento) => {
              const valor = evento.target.value;
              alCambiar({ ...valores, [sede.sedeId]: esRolSede(valor) ? valor : '' });
            }}
          />
        );
      })}
      {error ? <ErrorCampo id={idError}>{error}</ErrorCampo> : null}
    </fieldset>
  );
}
