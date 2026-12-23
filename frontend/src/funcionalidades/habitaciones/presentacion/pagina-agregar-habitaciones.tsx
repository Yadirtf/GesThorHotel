import { Fragment, useState, type ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Inventario } from '../dominio/inventario';
import { expandirRango, type LoteHecho, siguientePiso } from '../dominio/numeros';
import { Agregadas, type Hecho } from './agregadas';
import { ConInventario } from './con-inventario';
import { FormularioAgregar } from './formulario-agregar';
import { PaginaNuevoTipo } from './pagina-nuevo-tipo';
import { crearBorrador } from './use-agregar';

export interface PropiedadesPaginaAgregar {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  /** El tipo recién creado en el paso 1. */
  readonly tipoId?: string | undefined;
  /** Se pidió crear otro tipo desde aquí. */
  readonly creandoTipo: boolean;
  readonly alCrearTipo: (tipoId: string) => void;
  /** «Es de otro tipo»: lleva al paso 1. */
  readonly enlaceOtroTipo: ReactNode;
  /** «¿Son muchas? Súbelas desde Excel». */
  readonly enlaceImportar: ReactNode;
  readonly enlaceVolver: ReactNode;
  readonly enlaceVer: ReactNode;
}

/** Agregar habitaciones por rango. La primera vez empieza por describir un tipo. */
export function PaginaAgregarHabitaciones(propiedades: PropiedadesPaginaAgregar) {
  return (
    <ConInventario
      sedeId={propiedades.sede.sedeId}
      titulo="Agregar habitaciones"
      enlaceVolver={propiedades.enlaceVolver}
    >
      {(inventario) => <Pasos {...propiedades} inventario={inventario} />}
    </ConInventario>
  );
}

type PropiedadesPasos = PropiedadesPaginaAgregar & { readonly inventario: Inventario };

/** Cómo se llegó al formulario: al volver de un paso, el foco va a su título y no se queda en el aire. */
type Llegada = 'entrada' | 'tras-crear-tipo' | 'otra-vuelta';

/** Describir un tipo, llenar, confirmar y, si se quiere, seguir con el piso de arriba sin volver a elegirlo. */
function Pasos(propiedades: PropiedadesPasos) {
  const { sede, inventario, tipoId, creandoTipo, alCrearTipo, enlaceVolver } = propiedades;
  // Se decide al entrar: el paso 1 no se cambia solo por el 2 cuando la lista se entera del tipo nuevo.
  const [sinTipos] = useState(inventario.tipos.length === 0);
  const [borrador, setBorrador] = useState(() =>
    crearBorrador(inventario, tipoInicial(inventario, tipoId), null),
  );
  const [hecho, setHecho] = useState<Hecho | null>(null);
  const [llegada, setLlegada] = useState<Llegada>('entrada');
  if (creandoTipo || (sinTipos && !tipoId)) {
    return (
      <PaginaNuevoTipo
        sedeId={sede.sedeId}
        comoPaso
        enlaceVolver={enlaceVolver}
        alCrear={(tipo) => {
          setBorrador((previo) => ({ ...previo, tipoId: tipo.tipoId }));
          setLlegada('tras-crear-tipo');
          alCrearTipo(tipo.tipoId);
        }}
      />
    );
  }
  if (hecho) {
    const seguir = (proximo: LoteHecho | null) => {
      setBorrador((previo) => crearBorrador(inventario, previo.tipoId, proximo));
      setLlegada('otra-vuelta');
      setHecho(null);
    };
    return (
      <Agregadas
        hecho={hecho}
        proximo={pisoPorProponer(hecho, inventario)}
        alSeguir={seguir}
        enlaceVer={propiedades.enlaceVer}
      />
    );
  }
  const Zona = llegada === 'entrada' ? Fragment : ZonaEnfocada;
  return (
    <>
      {enlaceVolver}
      <Zona>
        <EncabezadoPagina
          antetitulo={llegada === 'tras-crear-tipo' ? 'Paso 2 de 2' : sede.nombre}
          titulo="Agregar habitaciones"
          descripcion={<ComoSeAgregan enlaceImportar={propiedades.enlaceImportar} />}
        />
      </Zona>
      <FormularioAgregar
        sedeId={sede.sedeId}
        inventario={inventario}
        borrador={borrador}
        setBorrador={setBorrador}
        enlaceOtroTipo={propiedades.enlaceOtroTipo}
        alAgregar={setHecho}
      />
    </>
  );
}

function ComoSeAgregan({ enlaceImportar }: { readonly enlaceImportar: ReactNode }) {
  return (
    <>
      <p>Las del mismo tipo y piso se agregan juntas: de la 101 a la 110 en un solo paso.</p>
      {enlaceImportar}
    </>
  );
}

/** El de la dirección o, si solo hay uno, ese. */
function tipoInicial({ tipos }: Inventario, tipoId: string | undefined): string {
  const [unico, ...otros] = tipos;
  return tipoId ?? (unico && otros.length === 0 ? unico.tipoId : '');
}

/** El de arriba, salvo que ya tenga alguna de esas habitaciones: ahí no hay nada igual que repetir. */
function pisoPorProponer(hecho: LoteHecho, { habitaciones }: Inventario): LoteHecho | null {
  const proximo = siguientePiso(hecho);
  const rango = proximo && expandirRango(proximo.desde, proximo.hasta);
  return rango?.ok && !habitaciones.some((h) => rango.valor.includes(h.numero)) ? proximo : null;
}
