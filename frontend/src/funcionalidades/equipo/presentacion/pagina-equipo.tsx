import type { ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { Miembro } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { gestorDe, nombresDeSedes } from './gestor';
import { ListaInvitaciones } from './lista-invitaciones';
import { ListaPersonas } from './lista-personas';
import { useMiembros, usePendientes } from './use-equipo';

export interface PropiedadesPaginaEquipo {
  readonly acceso: AccesoListo;
  /** «Invitar a alguien» (lo pone la ruta). */
  readonly enlaceInvitar: ReactNode;
  readonly enlaceMiembro: (miembro: Miembro) => ReactNode;
}

/**
 * Tu equipo: quién entra al hotel y con qué rol en cada sede, y las invitaciones que esperan respuesta. Una
 * sola acción principal, invitar; lo demás se hace desde la ficha de cada persona.
 */
export function PaginaEquipo({ acceso, enlaceInvitar, enlaceMiembro }: PropiedadesPaginaEquipo) {
  const { sedeId } = acceso.sede;
  const gestiona = acceso.puede('equipo.gestionar');
  const miembros = useMiembros(sedeId);
  const pendientes = usePendientes(sedeId, gestiona);
  const datos = miembros.data;
  // Sin las invitaciones aún no se sabe si «trabaja solo»: se espera en vez de mostrarlo y quitarlo.
  const listo = datos !== undefined && (!gestiona || pendientes.data !== undefined);
  const invitaciones = pendientes.data?.ok ? pendientes.data.valor : [];
  const solo = datos?.ok === true && datos.valor.length <= 1 && invitaciones.length === 0;

  return (
    <>
      <EncabezadoPagina
        antetitulo="Equipo"
        titulo="Tu equipo"
        descripcion="Quién entra a tu hotel y qué puede hacer en cada sede."
        // Una sola acción principal: con la lista vacía, invitar va en el estado vacío.
        acciones={gestiona && listo && !solo ? enlaceInvitar : undefined}
      />
      {!datos || !listo ? (
        <CargandoFichas etiqueta="Cargando tu equipo" />
      ) : !datos.ok ? (
        <AvisoErrorEquipo error={datos.error} reintentar={() => void miembros.refetch()} />
      ) : (
        <>
          {pendientes.data?.ok === false ? (
            <AvisoErrorEquipo
              error={pendientes.data.error}
              reintentar={() => void pendientes.refetch()}
            />
          ) : null}
          {invitaciones.length > 0 ? (
            <ListaInvitaciones
              sedeId={sedeId}
              invitaciones={invitaciones}
              nombres={nombresDeSedes(acceso)}
            />
          ) : null}
          {solo && gestiona ? (
            <EstadoVacio
              icono="equipo"
              titulo="Por ahora, solo tú"
              descripcion="Invita a quien te ayuda en recepción, limpieza o mantenimiento. Cada persona entra con su usuario y ve solo lo que le toca. No necesita correo: le llega un enlace por WhatsApp."
              accion={enlaceInvitar}
            />
          ) : (
            <ListaPersonas
              miembros={datos.valor}
              gestor={gestorDe(acceso)}
              nombres={nombresDeSedes(acceso)}
              enlaceMiembro={enlaceMiembro}
            />
          )}
        </>
      )}
    </>
  );
}
