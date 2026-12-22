import { createFileRoute, Link } from '@tanstack/react-router';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { TarjetaEquipoInicio } from '@/funcionalidades/equipo';
import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';
import { TarjetaHabitacionesInicio } from '@/funcionalidades/habitaciones';
import { TarjetaHuespedesInicio } from '@/funcionalidades/huespedes';
import { TarjetaPoliticasInicio } from '@/funcionalidades/politicas';
import { TarjetaSedesInicio } from '@/funcionalidades/sedes';
import { useSesion } from '@/funcionalidades/sesion';
import { TarjetaTarifasInicio } from '@/funcionalidades/tarifas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { Portada } from '../componentes/portada';

/** Con sesión saluda a quien entró; sin ella, la portada invita a registrar el hotel o a entrar. */
function Bienvenida() {
  const { sesion } = useSesion();
  if (sesion.estado === 'comprobando') {
    // Mismo alto que el encabezado: nada salta mientras se recupera la sesión.
    return <Esqueleto className="h-40 max-w-2xl" />;
  }
  if (sesion.estado === 'activa') {
    return (
      <EncabezadoPagina
        antetitulo="Inicio"
        titulo={`Hola, ${sesion.perfil.nombre}`}
        descripcion="Ya estás dentro de tu hotel."
      />
    );
  }
  return <Portada />;
}

function PaginaInicio() {
  return (
    <Pagina>
      <Bienvenida />
      <div className="grid gap-4 empty:hidden lg:grid-cols-2 lg:[&>:first-child:nth-last-child(odd)]:col-span-2">
        <TarjetaHuespedesInicio
          enlace={
            <Link to="/huespedes" className={clasesEnlaceSecundario}>
              Buscar huésped
            </Link>
          }
        />
        <TarjetaHabitacionesInicio
          enlace={
            <Link to="/habitaciones" className={clasesEnlaceSecundario}>
              Ver habitaciones
            </Link>
          }
        />
        <TarjetaTarifasInicio
          enlace={
            <Link to="/tarifas" className={clasesEnlaceSecundario}>
              Ver tarifas
            </Link>
          }
        />
        <TarjetaPoliticasInicio
          enlace={
            <Link to="/politicas" className={clasesEnlaceSecundario}>
              Ver políticas
            </Link>
          }
        />
        <TarjetaEquipoInicio
          enlace={
            <Link to="/equipo" className={clasesEnlaceSecundario}>
              Ver equipo
            </Link>
          }
        />
        <TarjetaSedesInicio
          enlace={
            <Link to="/sedes" className={clasesEnlaceSecundario}>
              Ver sedes
            </Link>
          }
        />
      </div>
      <PanelEstadoServicio />
    </Pagina>
  );
}

export const Route = createFileRoute('/')({
  component: PaginaInicio,
});
