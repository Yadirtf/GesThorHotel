import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { EstadoDeCuenta } from '../dominio/estado-de-cuenta';
import { ListaRenglones, type PropiedadesRenglones, TablaRenglones } from './renglones-estado';
import type { Acciones } from './use-acciones';
import type { EstadoLeido } from './use-estado-de-cuenta';

export interface PropiedadesCuenta {
  readonly acceso: AccesoListo;
  readonly estado: EstadoLeido;
  readonly leido: EstadoDeCuenta;
  readonly enlaceReserva: PropiedadesRenglones['enlaceReserva'];
  /** A sus datos; null si quien mira no maneja las empresas. */
  readonly enlaceEmpresa: ReactNode;
}
interface PropiedadesContenido extends Omit<PropiedadesCuenta, 'enlaceEmpresa'> {
  readonly acciones: Acciones;
  readonly ancha: boolean;
  readonly variasSedes: boolean;
}

/** Las cuentas y los pagos, y qué tan recientes son. */
export function Contenido({
  acceso,
  estado,
  leido,
  enlaceReserva,
  acciones,
  ancha,
  variasSedes,
}: PropiedadesContenido) {
  const { error, mas } = estado;
  return (
    <>
      {leido.renglones.length === 0 ? (
        <EstadoVacio
          icono="maletin"
          titulo="Aún no hay cuentas de esta empresa"
          descripcion="Aquí verás las que quede debiendo y lo que vaya pagando."
        />
      ) : (
        <LoAnotado {...{ acceso, estado, leido, enlaceReserva, acciones, ancha, variasSedes }} />
      )}
      <EstadoLectura
        leidoEn={estado.leidoEn}
        fallo={!error || mas.fallo ? null : error === 'sin-conexion' ? 'sin-conexion' : 'otro'}
        cargando={estado.cargando}
        enPausa={estado.enPausa}
        refrescar={estado.refrescar}
      />
    </>
  );
}

function LoAnotado({
  acceso,
  estado,
  leido,
  enlaceReserva,
  acciones,
  ancha,
  variasSedes,
}: PropiedadesContenido) {
  const { sede } = acceso;
  const { archivada, renglones } = leido;
  const Renglones = ancha ? TablaRenglones : ListaRenglones;
  const nombreSede = (id: string) =>
    acceso.acceso.sedes.find(({ sedeId }) => sedeId === id)?.nombre ?? 'Otra sede';
  const deOtra = renglones.some((r) => r.clase !== 'cuenta' && r.sedeId !== sede.sedeId);
  const anula = sede.permisos.includes('folios.anular_pagos');
  return (
    <>
      <Renglones
        renglones={renglones}
        sedeId={sede.sedeId}
        nombreSede={variasSedes ? nombreSede : null}
        enlaceReserva={sede.permisos.includes('folios.gestionar') ? enlaceReserva : null}
        alAnular={anula && !archivada ? acciones.abrirAnular : null}
        anulaLoSuyo={sede.permisos.includes('folios.anular_propios')}
      />
      <VerMas mas={estado.mas} />
      <p className="text-detalle text-texto-suave">
        Los pagos bajan el total. No se reparten entre reservas.
        {anula && deOtra && !archivada ? ' Lo de otra sede se anula desde esa sede.' : null}
        {anula && archivada ? ' Está archivada. Para anular algo, primero vuelve a usarla.' : null}
      </p>
    </>
  );
}

const VerMas = ({ mas }: { readonly mas: EstadoLeido['mas'] }) =>
  mas.hay ? (
    <div className="flex flex-wrap items-center gap-3">
      {mas.fallo && !mas.trayendo ? <p role="status">No pudimos traer más.</p> : null}
      <Boton variante="secundario" cargando={mas.trayendo} onClick={mas.traer}>
        {mas.trayendo ? 'Trayendo más…' : mas.fallo ? 'Reintentar' : 'Ver más'}
      </Boton>
    </div>
  ) : null;
