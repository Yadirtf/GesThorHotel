import { useEffect, useId, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Marca } from '../aplicacion/puertos/marca-primer-dia';
import { type EstadoPaso, estaCompleto, obligatoriosPendientes } from '../dominio/pasos';
import { useMarca } from './contexto-primer-dia';
import { type EnlaceDePaso, ListaPasos } from './lista-pasos';
import { textoFaltan } from './textos-pasos';
import { type LecturaPasos, usePasosDelDueno, usePasosDeSede } from './use-pasos';

export interface QuienPrepara {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  readonly miembroId: string | null;
  /** El dueño además completa la sede e invita a su equipo; el administrador no puede. */
  readonly esDueno: boolean;
}

interface Propiedades extends QuienPrepara {
  readonly enlace: EnlaceDePaso;
}

/**
 * En Inicio, qué le falta al hotel para recibir su primera reserva (#91). Se marca solo con lo que ya existe, así que se
 * retoma en cualquier equipo; al completarse no vuelve a salir ni a consultar nada. Se monta de nuevo por sede.
 */
export function PrimerDia(propiedades: Propiedades) {
  const { miembroId, sede } = propiedades;
  const [marca, fijar] = useMarca(miembroId, sede.sedeId);
  if (marca === 'listo') return null;
  const Lector = propiedades.esDueno ? DelDueno : DelAdministrador;
  return <Lector {...propiedades} marca={marca} fijar={fijar} />;
}

interface ConMarca extends Propiedades {
  readonly marca: Marca | null;
  readonly fijar: (marca: Marca | null) => void;
}
const DelDueno = (p: ConMarca) => (
  <Preparar {...p} lectura={usePasosDelDueno(p.sede.sedeId, p.miembroId)} />
);
const DelAdministrador = (p: ConMarca) => (
  <Preparar {...p} lectura={usePasosDeSede(p.sede.sedeId)} />
);

function Preparar({
  sede,
  marca,
  fijar,
  lectura,
  enlace,
}: ConMarca & { readonly lectura: LecturaPasos }) {
  const id = useId();
  const [tocada, setTocada] = useState(false);
  const pasos = lectura.estado === 'listo' ? lectura.pasos : null;
  const faltan = pasos ? obligatoriosPendientes(pasos) : 0;
  const pausada = marca === 'pausado';
  // Si la dejó para después y solo queda lo opcional, no hay nada que recordarle.
  const terminado = pasos !== null && (estaCompleto(pasos) || (pausada && faltan === 0));
  useEffect(() => {
    if (terminado) fijar('listo');
  }, [terminado, fijar]);
  if (terminado) return null;
  if (pausada && !pasos) {
    // Con su alto reservado: los atajos no se corren cuando llega.
    return lectura.estado === 'cargando' ? <Esqueleto className="h-20 max-w-2xl" /> : null;
  }

  const marcar = (nueva: Marca | null) => {
    setTocada(true);
    fijar(nueva);
  };
  const contenido = pausada ? (
    <Pausada
      faltan={faltan}
      alSeguir={() => {
        marcar(null);
      }}
    />
  ) : (
    <Tarjeta
      aria-labelledby={id}
      aria-busy={lectura.estado === 'cargando'}
      className="max-w-2xl space-y-6"
    >
      <div className="space-y-1">
        <h2 id={id} className="font-titulo text-subtitulo font-semibold break-words">
          Prepara {sede.nombre}
        </h2>
        {pasos ? <p className="text-texto-suave">{textoAvance(pasos, faltan)}</p> : null}
      </div>
      {pasos ? <ListaPasos pasos={pasos} enlace={enlace} /> : <SinPasos lectura={lectura} />}
      {pasos ? (
        <Boton
          variante="fantasma"
          className="-ml-(--relleno-control) max-w-[calc(100%+var(--relleno-control))] whitespace-normal"
          onClick={() => {
            marcar(faltan === 0 ? 'listo' : 'pausado');
          }}
        >
          {faltan === 0 ? 'No necesito equipo' : 'Lo termino después'}
        </Boton>
      ) : null}
    </Tarjeta>
  );
  return tocada ? <ZonaEnfocada key={marca ?? 'abierta'}>{contenido}</ZonaEnfocada> : contenido;
}

const textoAvance = (pasos: readonly EstadoPaso[], faltan: number): string =>
  faltan === 0
    ? 'Ya puedes recibir reservas. Si trabajas con más personas, invítalas.'
    : `${pasos.filter((p) => p.hecho).length} de ${pasos.length} pasos listos`;

function Pausada({ faltan, alSeguir }: { readonly faltan: number; readonly alSeguir: () => void }) {
  return (
    <div className="flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-tarjeta border border-borde bg-superficie px-4 py-3">
      <p className="min-w-0 flex-1 basis-48">{textoFaltan(faltan)}</p>
      <Boton variante="secundario" onClick={alSeguir}>
        Seguir
      </Boton>
    </div>
  );
}

function SinPasos({ lectura }: { readonly lectura: LecturaPasos }) {
  if (lectura.estado !== 'fallo') {
    return (
      <>
        <p role="status" className="sr-only">
          Revisando qué falta
        </p>
        <Esqueleto className="h-64" />
      </>
    );
  }
  return (
    <Aviso tono="advertencia" titulo="No pudimos revisar qué te falta">
      <p>
        {lectura.sinConexion
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo falló de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={lectura.reintentando}
        onClick={lectura.reintentar}
      >
        Reintentar
      </Boton>
    </Aviso>
  );
}
