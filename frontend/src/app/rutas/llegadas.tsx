import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { leerVistaLlegadas, PaginaLlegadas, type VistaLlegadas } from '@/funcionalidades/llegadas';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function LlegadasDeSede({
  sede,
  alPedirContrasena,
}: Pick<AccesoListo, 'sede'> & { readonly alPedirContrasena: () => void }) {
  const vista = Route.useSearch();
  const navegar = useNavigate();
  const { sesion } = useSesion();
  const { sedeId, permisos } = sede;
  return (
    <PaginaLlegadas
      sede={sede}
      vista={vista}
      alCambiar={(nueva) =>
        void navegar({ to: '/llegadas', search: nueva, replace: true, resetScroll: false })
      }
      alPedirContrasena={
        sesion.estado === 'activa' && sesion.perfil.conPin ? alPedirContrasena : null
      }
      enlaceCuenta={
        permisos.includes('folios.gestionar')
          ? (estadia) => <EnlaceCuenta reserva={estadia} deLlegadas={vista} />
          : null
      }
      enlaceLimpieza={
        permisos.includes('estados.gestionar')
          ? ({ habitacionId, numero }) => (
              <Link
                to="/limpieza"
                state={{ buscada: { que: 'habitacion', id: habitacionId, sedeId } }}
                className={clasesEnlaceSecundario}
                aria-label={`Ver en Limpieza la ${numero}`}
              >
                Ver en Limpieza
              </Link>
            )
          : null
      }
      enlaceCambiar={({ numero }) => (
        <Link
          to="/calendario"
          state={{ buscada: { que: 'reserva', id: String(numero), sedeId } }}
          className={clasesEnlaceSecundario}
          aria-label={`Cambiar habitación, reserva ${numero}`}
        >
          Cambiar habitación
        </Link>
      )}
      enlaceCalendario={
        <Link to="/calendario" className={clasesEnlaceSecundario}>
          Ver el calendario
        </Link>
      }
      enlaceAgregar={
        <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
          Agregar habitaciones
        </Link>
      }
    />
  );
}

function RutaLlegadas() {
  const [conContrasena, setConContrasena] = useState(false);
  return (
    <PantallaReservas
      volver="/llegadas"
      ancho="ancha"
      conContrasena={conContrasena}
      sinContrasena={
        <Boton
          variante="fantasma"
          onClick={() => {
            setConContrasena(false);
          }}
        >
          Volver a Llegadas
        </Boton>
      }
    >
      {({ sede }) => (
        <LlegadasDeSede
          key={sede.sedeId}
          sede={sede}
          alPedirContrasena={() => {
            setConContrasena(true);
          }}
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/llegadas')({
  validateSearch: (busqueda: Record<string, unknown>): VistaLlegadas => leerVistaLlegadas(busqueda),
  component: RutaLlegadas,
});
