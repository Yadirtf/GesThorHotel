import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { type AccesoListo, useRefrescarAcceso } from '@/funcionalidades/acceso';
import { PaginaSede } from '@/funcionalidades/sedes';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { destinoSeguro } from '../navegacion/volver';

function RutaSede() {
  const { sedeId } = Route.useParams();
  const navegar = useNavigate();
  const refrescarAcceso = useRefrescarAcceso();
  /**
   * Tras desactivar o reactivar: si apagó la sede en la que trabaja, pasa a otra de las suyas (así no cae en
   * «elige tu sede»); vuelve a la lista con el resultado y solo entonces refresca el acceso.
   */
  const alCambiarEstado = (acceso: AccesoListo) => async (mensaje: string) => {
    if (acceso.sede.sedeId === sedeId) {
      const otra = acceso.acceso.sedes.find((s) => s.sedeId !== sedeId);
      if (otra) acceso.elegir(otra.sedeId);
    }
    await navegar({ to: '/sedes', state: { sedeHecha: mensaje } });
    await refrescarAcceso();
  };
  return (
    <PantallaTrabajo volver={destinoSeguro(`/sedes/${sedeId}`)} ancho="angosta">
      {(acceso) => (
        <PaginaSede
          key={sedeId}
          sedeId={sedeId}
          sedeActiva={acceso.sede.sedeId}
          alCambiarEstado={(mensaje) => void alCambiarEstado(acceso)(mensaje)}
          enlaceSedes={
            <Link to="/sedes" className={`${clasesEnlaceTexto} gap-2`}>
              <Icono nombre="flecha" className="rotate-180" />
              Tus sedes
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/sedes/$sedeId')({
  component: RutaSede,
});
