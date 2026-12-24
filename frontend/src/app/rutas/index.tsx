import { createFileRoute } from '@tanstack/react-router';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';
import { useSesion } from '@/funcionalidades/sesion';

import { Portada } from '../componentes/portada';
import { AtajosInicio } from '../menu/atajos-inicio';
import { AvisosInicio } from '../menu/avisos-inicio';
import { CajaInicio } from '../menu/caja-inicio';
import { PrimerDiaInicio } from '../menu/primer-dia-inicio';

/** Con sesión saluda a quien entró; sin ella, la portada invita a registrar el hotel o a entrar. */
function Bienvenida() {
  const { sesion } = useSesion();
  if (sesion.estado === 'comprobando') {
    // Mismo alto que el encabezado: nada salta mientras se recupera la sesión.
    return <Esqueleto className="h-40 max-w-2xl" />;
  }
  if (sesion.estado === 'anonima') return <Portada />;
  return (
    <>
      <EncabezadoPagina antetitulo="Inicio" titulo={`Hola, ${sesion.perfil.nombre}`} />
      {/* De otro día y sin cerrar: es lo primero que necesita quien llega. */}
      <CajaInicio olvidada />
      <PrimerDiaInicio />
      <AtajosInicio />
      <CajaInicio />
      {/* Después de los atajos: llega más tarde y no los mueve. */}
      <AvisosInicio />
    </>
  );
}

function PaginaInicio() {
  return (
    <Pagina>
      <Bienvenida />
      <PanelEstadoServicio />
    </Pagina>
  );
}

export const Route = createFileRoute('/')({
  component: PaginaInicio,
});
