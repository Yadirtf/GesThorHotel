import type { ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { Miembro } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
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
  const nombres = nombresDeSedes(acceso);

  const encabezado = (
    <EncabezadoPagina
      antetitulo="Equipo"
      titulo="Tu equipo"
      descripcion="Quién entra a tu hotel y qué puede hacer en cada sede."
      acciones={gestiona ? enlaceInvitar : undefined}
    />
  );
  const datos = miembros.data;
  if (!datos)
    return (
      <>
        {encabezado}
        <EsqueletoTexto lineas={6} />
      </>
    );
  if (!datos.ok) {
    return (
      <>
        {encabezado}
        <AvisoErrorEquipo error={datos.error} reintentar={() => void miembros.refetch()} />
      </>
    );
  }
  const invitaciones = pendientes.data?.ok ? pendientes.data.valor : [];
  const solo = datos.valor.length <= 1 && invitaciones.length === 0;
  return (
    <>
      {encabezado}
      {pendientes.data && !pendientes.data.ok ? (
        <AvisoErrorEquipo error={pendientes.data.error} />
      ) : null}
      {invitaciones.length > 0 ? (
        <ListaInvitaciones sedeId={sedeId} invitaciones={invitaciones} nombres={nombres} />
      ) : null}
      {solo && gestiona ? (
        <EstadoVacio
          icono="equipo"
          titulo="Aún trabajas solo"
          descripcion="Invita a recepción, ama de llaves o mantenimiento. No necesitan correo: les llega un enlace por WhatsApp."
          accion={enlaceInvitar}
        />
      ) : (
        <ListaPersonas
          miembros={datos.valor}
          gestor={gestorDe(acceso)}
          nombres={nombres}
          enlaceMiembro={enlaceMiembro}
        />
      )}
    </>
  );
}
