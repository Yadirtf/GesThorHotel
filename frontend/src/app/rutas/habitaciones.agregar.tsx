import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { ConPermisoHabitaciones, PaginaAgregarHabitaciones } from '@/funcionalidades/habitaciones';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { EnlaceHabitaciones } from '../navegacion/enlace-habitaciones';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { SiguientePaso } from '../navegacion/siguiente-paso';

interface Busqueda {
  /** `tipo`: describir un tipo antes de agregar. Sin paso, el rango. */
  readonly paso?: 'tipo';
  /** El tipo recién creado, ya elegido. */
  readonly tipo?: string;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function RutaAgregarHabitaciones() {
  const { paso, tipo } = Route.useSearch();
  const navegar = useNavigate();
  return (
    <PantallaTrabajo volver="/habitaciones/agregar" ancho="angosta">
      {(acceso) => (
        <ConPermisoHabitaciones
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          <PaginaAgregarHabitaciones
            key={acceso.sede.sedeId}
            sede={acceso.sede}
            tipoId={tipo}
            creandoTipo={paso === 'tipo'}
            alCrearTipo={(tipoId) =>
              void navegar({
                to: '/habitaciones/agregar',
                search: { tipo: tipoId },
                replace: true,
              })
            }
            enlaceOtroTipo={
              <Link
                to="/habitaciones/agregar"
                search={{ paso: 'tipo' }}
                className={clasesEnlaceTexto}
              >
                Son de un tipo nuevo
              </Link>
            }
            enlaceImportar={
              <Link to="/habitaciones/importar" className={clasesEnlaceTexto}>
                ¿Son muchas? Súbelas desde Excel
              </Link>
            }
            enlaceVolver={<EnlaceHabitaciones />}
            enlaceVer={
              <SiguientePaso
                tras="habitaciones"
                className={clasesEnlaceSecundario}
                habitual={
                  <Link to="/habitaciones" className={clasesEnlaceSecundario}>
                    Ver las habitaciones
                  </Link>
                }
              />
            }
          />
        </ConPermisoHabitaciones>
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/habitaciones/agregar')({
  component: RutaAgregarHabitaciones,
  validateSearch: (busqueda: Record<string, unknown>): Busqueda => ({
    ...(busqueda.paso === 'tipo' ? { paso: 'tipo' } : {}),
    ...(typeof busqueda.tipo === 'string' && UUID.test(busqueda.tipo)
      ? { tipo: busqueda.tipo }
      : {}),
  }),
});
