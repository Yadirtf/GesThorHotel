import { useState, type RefObject, type SyntheticEvent } from 'react';

import type { AccesoListo } from '@/funcionalidades/acceso';

import { asignacionesDe, rolesPorSede, type RolesPorSede } from '../dominio/alcance';
import type { EnlaceInvitacion } from '../dominio/equipo';
import { validarInvitacion, type ErroresInvitacion } from '../dominio/validar-invitacion';
import { useCasosEquipo } from './contexto-equipo';
import { sedesGestionables } from './gestor';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { useAccionEquipo } from './use-equipo';

export interface InvitacionCreada {
  readonly nombre: string;
  readonly enlace: EnlaceInvitacion;
}

/** Recepción en la sede en la que trabaja (o la primera que gestiona); nada en las demás. */
function rolesIniciales(
  sedes: readonly { readonly sedeId: string }[],
  sedeActiva: string,
): RolesPorSede {
  const base = rolesPorSede(
    sedes.map((s) => s.sedeId),
    [],
  );
  const activa = sedes.find((s) => s.sedeId === sedeActiva) ?? sedes[0];
  return activa ? { ...base, [activa.sedeId]: 'recepcion' } : base;
}

/**
 * Estado del formulario de invitar. La sede en la que trabaja ya viene con Recepción, el rol más común:
 * invitar a la recepcionista es escribir su nombre y tocar un botón. Con errores, el foco va al primero, y
 * cada error se borra en cuanto se corrige ese campo.
 */
export function useFormularioInvitar(
  acceso: AccesoListo,
  formulario: RefObject<HTMLFormElement | null>,
) {
  const casos = useCasosEquipo();
  const sedes = sedesGestionables(acceso);
  const inicial = () => rolesIniciales(sedes, acceso.sede.sedeId);
  const [nombre, setNombre] = useState('');
  const [roles, setRoles] = useState<RolesPorSede>(inicial);
  const [errores, setErrores] = useState<ErroresInvitacion>({});
  const [creada, setCreada] = useState<InvitacionCreada | null>(null);
  const invitar = useAccionEquipo(acceso.sede.sedeId, casos.invitar);

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const validada = validarInvitacion({ nombre, roles: asignacionesDe(roles) });
    setErrores(validada.ok ? {} : validada.error);
    if (!validada.ok) {
      enfocarPrimerError(formulario.current);
      return;
    }
    invitar.mutate(validada.valor, {
      onSuccess: (r) => {
        if (r.ok) setCreada({ nombre: validada.valor.nombre, enlace: r.valor });
        else if (r.error.tipo === 'datos') setErrores(r.error.campos);
      },
    });
  };
  const otra = () => {
    setCreada(null);
    setNombre('');
    setRoles(inicial());
    invitar.reset();
  };
  const fallo = invitar.data?.ok === false ? invitar.data.error : null;
  return {
    sedes,
    campos: {
      nombre,
      roles,
      errores,
      setNombre: (valor: string) => {
        setNombre(valor);
        setErrores(({ roles: r }) => (r ? { roles: r } : {}));
      },
      setRoles: (valor: RolesPorSede) => {
        setRoles(valor);
        setErrores(({ nombre: n }) => (n ? { nombre: n } : {}));
      },
    },
    enviando: invitar.isPending,
    fallo: fallo?.tipo === 'datos' ? null : fallo,
    creada,
    enviar,
    otra,
  };
}
