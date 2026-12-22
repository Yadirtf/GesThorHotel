import { useState, type ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Inventario } from '../dominio/inventario';
import { type LoteHecho, siguientePiso } from '../dominio/numeros';
import { ConInventario } from './con-inventario';
import { FormularioAgregar } from './formulario-agregar';
import { PaginaNuevoTipo } from './pagina-nuevo-tipo';
import { textoHabitaciones } from './textos-inventario';

export interface PropiedadesPaginaAgregar {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  /** El tipo recién creado en el paso 1. */
  readonly tipoId?: string | undefined;
  /** Se pidió crear otro tipo desde aquí. */
  readonly creandoTipo: boolean;
  readonly alCrearTipo: (tipoId: string) => void;
  /** «Es de otro tipo»: lleva al paso 1. */
  readonly enlaceOtroTipo: ReactNode;
  readonly enlaceVolver: ReactNode;
  readonly enlaceVer: ReactNode;
}

/** Agregar habitaciones por rango. La primera vez empieza por describir un tipo. */
export function PaginaAgregarHabitaciones(propiedades: PropiedadesPaginaAgregar) {
  return (
    <ConInventario sedeId={propiedades.sede.sedeId}>
      {(inventario) => <Pasos {...propiedades} inventario={inventario} />}
    </ConInventario>
  );
}

type PropiedadesPasos = PropiedadesPaginaAgregar & { readonly inventario: Inventario };

function Pasos(propiedades: PropiedadesPasos) {
  const { sede, inventario, tipoId, creandoTipo, alCrearTipo, enlaceVolver } = propiedades;
  // Se decide al entrar: el paso 1 no se cambia solo por el 2 cuando la lista se entera del tipo nuevo.
  const [sinTipos] = useState(inventario.tipos.length === 0);
  if (!creandoTipo && !(sinTipos && !tipoId)) return <Rango {...propiedades} />;
  return (
    <PaginaNuevoTipo
      sedeId={sede.sedeId}
      comoPaso
      enlaceVolver={enlaceVolver}
      alCrear={(tipo) => {
        alCrearTipo(tipo.tipoId);
      }}
    />
  );
}

interface Hecho extends LoteHecho {
  readonly cantidad: number;
  readonly tipoId: string;
}

/** Llenar, confirmar y, si se quiere, seguir con el piso de arriba sin volver a elegir el tipo. */
function Rango({
  sede,
  inventario,
  tipoId,
  enlaceOtroTipo,
  enlaceVolver,
  enlaceVer,
}: PropiedadesPasos) {
  const [propuesto, setPropuesto] = useState<LoteHecho | null>(null);
  const [hecho, setHecho] = useState<Hecho | null>(null);
  const [elTipo, setElTipo] = useState(tipoId);
  const [unico, ...otros] = inventario.tipos;
  const tipoInicial =
    unico && otros.length === 0
      ? unico.tipoId
      : inventario.tipos.find((t) => t.tipoId === elTipo)?.tipoId;
  if (hecho) {
    const seguir = (proximo: LoteHecho | null) => {
      setPropuesto(proximo);
      setHecho(null);
    };
    return <Agregadas hecho={hecho} alSeguir={seguir} enlaceVer={enlaceVer} />;
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={tipoId ? 'Paso 2 de 2' : sede.nombre}
        titulo="Agregar habitaciones"
        descripcion="Las del mismo tipo y piso se agregan juntas: de la 101 a la 110 en un solo paso."
      />
      <FormularioAgregar
        sedeId={sede.sedeId}
        inventario={inventario}
        tipoInicial={tipoInicial ?? ''}
        propuesto={propuesto}
        enlaceOtroTipo={enlaceOtroTipo}
        alAgregar={(lote) => {
          setElTipo(lote.tipoId);
          setHecho(lote);
        }}
      />
    </>
  );
}

function Agregadas({
  hecho,
  alSeguir,
  enlaceVer,
}: {
  readonly hecho: Hecho;
  readonly alSeguir: (proximo: LoteHecho | null) => void;
  readonly enlaceVer: ReactNode;
}) {
  const proximo = siguientePiso(hecho);
  return (
    <ZonaEnfocada className="space-y-8">
      <EncabezadoPagina
        antetitulo="Habitaciones"
        titulo={`Listo. Agregaste ${textoHabitaciones(hecho.cantidad)}${hecho.nombrePiso ? ` a ${hecho.nombrePiso}` : ''}`}
        descripcion={
          proximo
            ? `¿El ${proximo.nombrePiso} es igual? Te proponemos ${proximo.hasta ? `de la ${proximo.desde} a la ${proximo.hasta}` : `la ${proximo.desde}`} y lo revisas antes de agregarlas.`
            : 'Sigue con otras o revisa cómo quedaron.'
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        {proximo ? (
          <Boton
            onClick={() => {
              alSeguir(proximo);
            }}
          >
            Agregar las del {proximo.nombrePiso}
          </Boton>
        ) : null}
        <Boton
          variante={proximo ? 'secundario' : 'primario'}
          onClick={() => {
            alSeguir(null);
          }}
        >
          Agregar otras
        </Boton>
        {enlaceVer}
      </div>
    </ZonaEnfocada>
  );
}
