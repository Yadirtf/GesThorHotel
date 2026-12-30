import { createFileRoute, Navigate } from '@tanstack/react-router';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { useAcceso } from '@/funcionalidades/acceso';
import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';
import { useSesion } from '@/funcionalidades/sesion';
import { useVisita } from '@/funcionalidades/soporte';

import { Portada } from '../componentes/portada';
import { AtajosInicio } from '../menu/atajos-inicio';
import { AvisosInicio } from '../menu/avisos-inicio';
import { CajaInicio } from '../menu/caja-inicio';
import { CierreInicio } from '../menu/cierre-inicio';
import { PrimerDiaInicio } from '../menu/primer-dia-inicio';
import { useListaPropia } from '../navegacion/use-lista-propia';
import { useSinSesionAun } from '../navegacion/use-sin-sesion-aun';
import { useSoloSuLista } from '../navegacion/use-solo-su-lista';
import { InicioSoporte } from '../soporte/inicio-soporte';

/** Quien limpia abre la app sin señal y sigue en su lista; a los demás se les dice qué hace falta (#104). */
function SinSesionAun({
  motivo,
}: {
  readonly motivo: NonNullable<ReturnType<typeof useSinSesionAun>>;
}) {
  const lista = useListaPropia();
  if (lista) return <Navigate to="/limpieza" replace />;
  if (lista === undefined || motivo === 'comprobando') {
    return <Esqueleto className="h-40 max-w-2xl" />;
  }
  // Con internet, quien no responde es el servicio: quien visita la página igual ve de qué se trata.
  const sinInternet = motivo === 'sin-senal' && !navigator.onLine;
  return sinInternet ? <Navigate to="/entrar" replace /> : <Portada />;
}

/** Con sesión saluda a quien entró; sin ella, la portada invita a registrar el hotel o a entrar. */
function Bienvenida() {
  const { sesion } = useSesion();
  const acceso = useAcceso();
  const soloSuLista = useSoloSuLista();
  const sinSesion = useSinSesionAun();
  if (sinSesion) return <SinSesionAun motivo={sinSesion} />;
  if (sesion.estado === 'comprobando' || acceso.estado === 'cargando') {
    // Mismo alto que el encabezado: nada salta mientras se sabe quién es y a dónde va.
    return <Esqueleto className="h-40 max-w-2xl" />;
  }
  if (sesion.estado === 'anonima') return <Portada />;
  if (soloSuLista) return <Navigate to="/limpieza" replace />;
  return (
    <>
      <EncabezadoPagina antetitulo="Inicio" titulo={`Hola, ${sesion.perfil.nombre}`} />
      {/* De otro día y sin cerrar: es lo primero que necesita quien llega. */}
      <CajaInicio olvidada />
      <PrimerDiaInicio />
      <AtajosInicio />
      <CajaInicio />
      <CierreInicio />
      {/* Después de los atajos: llega más tarde y no los mueve. */}
      <AvisosInicio />
    </>
  );
}

function PaginaInicio() {
  const visita = useVisita();
  if (visita) {
    return (
      <Pagina>
        <InicioSoporte hotel={visita.hotel} />
      </Pagina>
    );
  }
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
