import type { ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { TarjetaRestablecerVerificacion } from '@/funcionalidades/verificacion';

import { puedeGestionarA, usaVerificacion } from '../dominio/alcance';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { gestorDe } from './gestor';
import { TarjetaAccesoMiembro } from './tarjeta-acceso-miembro';
import { RolesDeDueno, TarjetaRolesMiembro } from './tarjeta-roles-miembro';
import { useMiembros } from './use-equipo';

export interface PropiedadesPaginaMiembro {
  readonly acceso: AccesoListo;
  readonly miembroId: string;
  /** «Volver a Tu equipo», arriba del título (lo pone la ruta). */
  readonly enlaceEquipo: ReactNode;
}

/** La ficha de una persona: su rol en cada sede y su acceso. Sale de la misma lista del equipo. */
export function PaginaMiembro({ acceso, miembroId, enlaceEquipo }: PropiedadesPaginaMiembro) {
  const { sedeId } = acceso.sede;
  const consulta = useMiembros(sedeId);
  const datos = consulta.data;
  if (!datos) return <CargandoFichas etiqueta="Cargando su ficha" cantidad={2} alto="h-48" />;
  if (!datos.ok) {
    return <AvisoErrorEquipo error={datos.error} reintentar={() => void consulta.refetch()} />;
  }
  const miembro = datos.valor.find((m) => m.miembroId === miembroId);
  const gestor = gestorDe(acceso);
  if (!miembro || !puedeGestionarA(gestor, miembro)) {
    return (
      <EstadoVacio
        nivel={1}
        icono="equipo"
        titulo={miembro ? 'No puedes cambiar a esta persona' : 'Esa persona no está en tu equipo'}
        descripcion={
          miembro
            ? 'Su acceso lo decide un dueño del hotel.'
            : 'Puede que alguien la haya quitado. Vuelve a la lista del equipo.'
        }
        accion={enlaceEquipo}
      />
    );
  }
  return (
    <>
      {enlaceEquipo}
      <EncabezadoPagina
        antetitulo="Equipo"
        titulo={miembro.nombre}
        descripcion={
          <span className="flex flex-wrap items-center gap-2">
            {miembro.correo}
            {miembro.esDueno ? <InsigniaEstado tono="exito">Dueño</InsigniaEstado> : null}
            {miembro.estado === 'inactivo' ? (
              <InsigniaEstado tono="advertencia">Dado de baja</InsigniaEstado>
            ) : null}
          </span>
        }
      />
      {miembro.estado === 'inactivo' ? null : miembro.esDueno ? (
        <RolesDeDueno />
      ) : (
        <TarjetaRolesMiembro acceso={acceso} miembro={miembro} />
      )}
      {gestor.esDueno && usaVerificacion(miembro) ? (
        <TarjetaRestablecerVerificacion miembroId={miembro.miembroId} nombre={miembro.nombre} />
      ) : null}
      <TarjetaAccesoMiembro sedeId={sedeId} gestor={gestor} miembro={miembro} />
    </>
  );
}
