import { useState, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Habitacion, Inventario, Piso, TipoHabitacion } from '../dominio/inventario';
import { DialogoHabitacion } from './dialogo-habitacion';
import { DialogoPiso } from './dialogo-piso';
import { ListaTipos } from './lista-tipos';
import { SeccionPiso } from './seccion-piso';
import { enLista, textoHabitaciones } from './textos-inventario';

export interface PropiedadesInventarioSede {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  readonly inventario: Inventario;
  /** Hay una lista de Excel creándose: no se pide agregar lo que ya viene. */
  readonly enCamino: boolean;
  /** A «Agregar habitaciones», con el texto que toque (lo pone la ruta). */
  readonly enlaceAgregar: (texto: string) => ReactNode;
  readonly enlaceImportar: ReactNode;
  readonly enlaceNuevoTipo: ReactNode;
  readonly enlaceTipo: (tipo: TipoHabitacion) => ReactNode;
}

type Abierto =
  | { readonly habitacion: Habitacion }
  | { readonly piso: Piso; readonly numeros: readonly string[] }
  | null;

/** Una sede con al menos un tipo: sus pisos, sus habitaciones y sus tipos. */
export function InventarioSede({
  sede,
  inventario,
  enCamino,
  enlaceAgregar,
  enlaceImportar,
  enlaceNuevoTipo,
  enlaceTipo,
}: PropiedadesInventarioSede) {
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [avisado, setAvisado] = useState<{ clave: number; texto: string }>();
  const [guardado, setGuardado] = useState('');
  const vacia = inventario.habitaciones.length === 0;
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Habitaciones"
        descripcion={vacia ? undefined : resumen(inventario)}
        acciones={vacia ? undefined : enlaceAgregar('Agregar habitaciones')}
      />
      {avisado ? (
        <ZonaEnfocada key={avisado.clave}>
          <Aviso tono="exito" titulo={avisado.texto} />
        </ZonaEnfocada>
      ) : null}
      <p role="status" className="sr-only">
        {guardado}
      </p>
      {vacia && !enCamino ? (
        <FaltanHabitaciones enlaceAgregar={enlaceAgregar} enlaceImportar={enlaceImportar} />
      ) : null}
      <Pisos inventario={inventario} alAbrir={setAbierto} />
      <ListaTipos {...inventario} enlaceNuevo={enlaceNuevoTipo} enlaceTipo={enlaceTipo} />
      <DialogoAbierto
        abierto={abierto}
        sedeId={sede.sedeId}
        inventario={inventario}
        alCerrar={() => {
          setAbierto(null);
        }}
        // La ficha sigue en su sitio y ya muestra el cambio: el foco vuelve a ella y solo se anuncia.
        alGuardar={(hecho) => {
          setAbierto(null);
          setAvisado(undefined);
          setGuardado(hecho);
        }}
        alQuitar={(texto) => {
          setAbierto(null);
          setAvisado((previo) => ({ clave: (previo?.clave ?? 0) + 1, texto }));
        }}
      />
    </>
  );
}

function FaltanHabitaciones({
  enlaceAgregar,
  enlaceImportar,
}: Pick<PropiedadesInventarioSede, 'enlaceAgregar' | 'enlaceImportar'>) {
  return (
    <EstadoVacio
      icono="cama"
      titulo="Ya tienes tipos, faltan las habitaciones"
      descripcion="Agrégalas por rango: de la 101 a la 110 en un solo paso."
      accion={
        <>
          {enlaceAgregar('Agregar habitaciones')}
          {enlaceImportar}
        </>
      }
    />
  );
}

/** «24 habitaciones en 3 pisos. 2 están inactivas.» */
function resumen({ habitaciones, pisos }: Inventario): string {
  const inactivas = habitaciones.filter((h) => h.estado === 'inactiva').length;
  const enPisos =
    pisos.length === 0 ? '' : ` en ${pisos.length === 1 ? '1 piso' : `${pisos.length} pisos`}`;
  const aparte =
    inactivas === 0 ? '' : inactivas === 1 ? ' 1 está inactiva.' : ` ${inactivas} están inactivas.`;
  return `${textoHabitaciones(habitaciones.length)}${enPisos}.${aparte} Toca una para cambiarla.`;
}

function Pisos({
  inventario: { pisos, tipos, habitaciones },
  alAbrir,
}: {
  readonly inventario: Inventario;
  readonly alAbrir: (que: Abierto) => void;
}) {
  const sinPiso = habitaciones.filter((h) => h.pisoId === null);
  const grupos = [
    ...pisos.map((piso) => ({
      piso,
      suyas: habitaciones.filter((h) => h.pisoId === piso.pisoId),
    })),
    ...(sinPiso.length > 0 ? [{ piso: null, suyas: sinPiso }] : []),
  ];
  return grupos.map(({ piso, suyas }) => (
    <SeccionPiso
      key={piso?.pisoId ?? 'sin-piso'}
      piso={piso}
      solo={pisos.length === 0}
      habitaciones={suyas}
      tipos={tipos}
      alAbrir={(habitacion) => {
        alAbrir({ habitacion });
      }}
      alEditarPiso={(p) => {
        alAbrir({ piso: p, numeros: suyas.map((h) => h.numero) });
      }}
    />
  ));
}

function DialogoAbierto({
  abierto,
  inventario,
  ...comunes
}: {
  readonly abierto: Abierto;
  readonly inventario: Inventario;
  readonly sedeId: string;
  readonly alCerrar: () => void;
  readonly alGuardar: (hecho: string) => void;
  readonly alQuitar: (hecho: string) => void;
}) {
  if (!abierto) return null;
  if ('habitacion' in abierto) {
    return (
      <DialogoHabitacion {...comunes} habitacion={abierto.habitacion} inventario={inventario} />
    );
  }
  const { piso, numeros } = abierto;
  const algunas = enLista([...numeros.slice(0, 4), ...(numeros.length > 4 ? ['otras'] : [])]);
  return <DialogoPiso {...comunes} piso={piso} ocupadoPor={algunas} />;
}
