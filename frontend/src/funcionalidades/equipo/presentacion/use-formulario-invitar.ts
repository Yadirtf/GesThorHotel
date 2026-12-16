import { useState, type SyntheticEvent } from 'react';

import type { AccesoListo } from '@/funcionalidades/acceso';

import { asignacionesDe, rolesPorSede, type RolesPorSede } from '../dominio/alcance';
import type { EnlaceInvitacion } from '../dominio/equipo';
import { validarInvitacion, type ErroresInvitacion } from '../dominio/validar-invitacion';
import { useCasosEquipo } from './contexto-equipo';
import { sedesGestionables } from './gestor';
import { useAccionEquipo } from './use-equipo';

export interface InvitacionCreada {
  readonly nombre: string;
  readonly enlace: EnlaceInvitacion;
}

/**
 * Estado del formulario de invitar. Si solo hay una sede ya viene con Recepción, el rol más común: invitar a
 * la recepcionista es escribir su nombre y tocar un botón.
 */
export function useFormularioInvitar(acceso: AccesoListo) {
  const casos = useCasosEquipo();
  const sedes = sedesGestionables(acceso);
  const inicial = (): RolesPorSede => {
    const base = rolesPorSede(
      sedes.map((s) => s.sedeId),
      [],
    );
    const [unica] = sedes;
    return sedes.length === 1 && unica ? { ...base, [unica.sedeId]: 'recepcion' } : base;
  };
  const [nombre, setNombre] = useState('');
  const [roles, setRoles] = useState<RolesPorSede>(inicial);
  const [errores, setErrores] = useState<ErroresInvitacion>({});
  const [creada, setCreada] = useState<InvitacionCreada | null>(null);
  const invitar = useAccionEquipo(acceso.sede.sedeId, casos.invitar);

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const validada = validarInvitacion({ nombre, roles: asignacionesDe(roles) });
    setErrores(validada.ok ? {} : validada.error);
    if (!validada.ok) return;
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
    campos: { nombre, setNombre, roles, setRoles, errores },
    enviando: invitar.isPending,
    fallo: fallo?.tipo === 'datos' ? null : fallo,
    creada,
    enviar,
    otra,
  };
}
