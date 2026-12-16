import { useState } from 'react';

import { rolesAsignables } from '@/compartido/dominio/roles';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { asignacionesDe, mismosRoles, rolesPorSede, type RolesPorSede } from '../dominio/alcance';
import type { Miembro } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { useCasosEquipo } from './contexto-equipo';
import { EditorRolesSede } from './editor-roles-sede';
import { sedesGestionables } from './gestor';
import { useAccionEquipo } from './use-equipo';

/**
 * Los roles de una persona en las sedes que quien edita gestiona. Lo de las demás sedes no se toca: la API
 * lo conserva. «Guardar» solo se activa si algo cambió.
 */
/** Un dueño no tiene roles de sede: entra a todas. */
export function RolesDeDueno() {
  return (
    <Tarjeta aria-labelledby="titulo-roles" className="space-y-2">
      <h2 id="titulo-roles" className="font-titulo text-subtitulo font-semibold">
        Rol en cada sede
      </h2>
      <p className="text-texto-suave">
        Como dueño entra a todas las sedes y puede hacer todo. Para darle un rol de sede, quítale
        primero lo de dueño.
      </p>
    </Tarjeta>
  );
}

export function TarjetaRolesMiembro({
  acceso,
  miembro,
}: {
  readonly acceso: AccesoListo;
  readonly miembro: Miembro;
}) {
  const casos = useCasosEquipo();
  const sedes = sedesGestionables(acceso);
  const propias = sedes.map((s) => s.sedeId);
  const originales = miembro.roles.filter((r) => propias.includes(r.sedeId));
  const [valores, setValores] = useState<RolesPorSede>(() => rolesPorSede(propias, originales));
  const guardar = useAccionEquipo(acceso.sede.sedeId, (roles: ReturnType<typeof asignacionesDe>) =>
    casos.cambiarRoles(miembro.miembroId, roles),
  );
  const nuevos = asignacionesDe(valores);
  const cambio = !mismosRoles(nuevos, originales);
  const resultado = guardar.data;

  return (
    <Tarjeta aria-labelledby="titulo-roles" className="space-y-5">
      <h2 id="titulo-roles" className="font-titulo text-subtitulo font-semibold">
        Rol en cada sede
      </h2>
      <EditorRolesSede
        leyendaOculta
        sedes={sedes}
        roles={rolesAsignables(acceso.acceso.esDueno)}
        valores={valores}
        alCambiar={(nuevosValores) => {
          setValores(nuevosValores);
          guardar.reset();
        }}
        deshabilitado={guardar.isPending}
      />
      {nuevos.length === 0 && cambio ? (
        <Aviso tono="advertencia" titulo="No podrá entrar a ninguna de tus sedes">
          <p>Si ya no trabaja con ustedes, mejor dale de baja abajo.</p>
        </Aviso>
      ) : null}
      {resultado?.ok ? <Aviso tono="exito" titulo="Cambios guardados" /> : null}
      {resultado && !resultado.ok ? <AvisoErrorEquipo error={resultado.error} /> : null}
      <Boton
        disabled={!cambio}
        cargando={guardar.isPending}
        onClick={() => {
          guardar.mutate(nuevos);
        }}
      >
        {guardar.isPending ? 'Guardando…' : 'Guardar cambios'}
      </Boton>
    </Tarjeta>
  );
}
