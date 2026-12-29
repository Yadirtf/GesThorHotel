import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { leerVistaLlegadas, PaginaLlegadas, type VistaLlegadas } from '@/funcionalidades/llegadas';
import { useSesion } from '@/funcionalidades/sesion';

import { ConAnticipos } from '../componentes/con-anticipos';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCheckIn } from '../componentes/enlace-check-in';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { EnlaceRecibir } from '../componentes/enlace-recibir';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

const EnlaceLimpieza = ({
  habitacion: { habitacionId, numero },
  sedeId,
}: {
  readonly habitacion: { readonly habitacionId: string; readonly numero: string };
  readonly sedeId: string;
}) => (
  <Link
    to="/limpieza"
    state={{ buscada: { que: 'habitacion', id: habitacionId, sedeId } }}
    className={clasesEnlaceSecundario}
    aria-label={`Ver en Limpieza la ${numero}`}
  >
    Ver en Limpieza
  </Link>
);

const ENLACE_AGREGAR = (
  <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
    Agregar habitaciones
  </Link>
);

function LlegadasDeSede({
  sede,
  alPedirContrasena,
}: Pick<AccesoListo, 'sede'> & { readonly alPedirContrasena: () => void }) {
  const vista = Route.useSearch();
  const navegar = useNavigate();
  const { sesion } = useSesion();
  const { sedeId, permisos } = sede;
  return (
    <ConAnticipos key={sede.sedeId} sede={sede}>
      {({ registrar, marca }) => (
        <PaginaLlegadas
          marca={marca}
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
              ? (estadia, alCheckOut = false) => (
                  <EnlaceCuenta
                    {...{ reserva: estadia, alCheckOut }}
                    registrar={registrar(estadia.reservaId)}
                    deLlegadas={vista}
                  />
                )
              : null
          }
          enlaceLimpieza={
            permisos.includes('estados.gestionar')
              ? (habitacion) => <EnlaceLimpieza {...{ habitacion, sedeId }} />
              : null
          }
          enlaceCheckIn={(estadia, principal) => (
            <EnlaceCheckIn
              reserva={estadia}
              paso={estadia.alojado ? 'ver' : 'hacer'}
              principal={principal}
              deLlegadas={vista}
            />
          )}
          enlaceRecibir={<EnlaceRecibir deLlegadas={vista} />}
          enlaceCalendario={
            <Link to="/calendario" className={clasesEnlaceSecundario}>
              Ver el calendario
            </Link>
          }
          enlaceAgregar={ENLACE_AGREGAR}
        />
      )}
    </ConAnticipos>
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
