import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Icono } from '@/compartido/ui/iconos';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { contarNoches } from '../dominio/noches';
import { ajustarACapacidad } from '../dominio/precio-por-personas';
import type { Temporada, Tipo } from '../dominio/tarifas';
import { textoRango } from '../dominio/textos-fechas';
import type { TarifasListas } from './con-tarifas';
import { paraCuantas } from './textos-personas';

const PRECIOS_A_LA_VISTA = 3;

export interface EnlacesTemporadas {
  readonly enlaceNueva: ReactNode;
  readonly enlaceTemporada: (temporada: Temporada) => ReactNode;
  readonly enlaceRepetir: (temporada: Temporada) => ReactNode;
}

function textoPrecios({ precios, estanciaMinima }: Temporada, tipos: readonly Tipo[]): string {
  const textos = tipos.flatMap(({ tipoId, nombre, capacidad }) => {
    const suyo = precios.find((p) => p.tipoId === tipoId);
    return suyo
      ? [
          `${nombre} ${textoDinero(ajustarACapacidad(suyo, capacidad).precio)}${paraCuantas(suyo, capacidad)}`,
        ]
      : [];
  });
  if (textos.length === 0) {
    return estanciaMinima === null
      ? 'Sin precios: se cobra el normal'
      : 'Se cobra el precio normal';
  }
  const demas = textos.length - PRECIOS_A_LA_VISTA;
  const vistos = textos.slice(0, PRECIOS_A_LA_VISTA).join(' · ');
  return demas > 0 ? `${vistos} y ${demas} más` : vistos;
}

const detallesDe = (t: Temporada, tipos: readonly Tipo[], hoy: Fecha): readonly string[] => [
  `${textoRango(t.desde, t.hasta, hoy)} · ${textoNoches(contarNoches(t.desde, t.hasta))}`,
  textoPrecios(t, tipos),
  ...(t.estanciaMinima === null ? [] : [`Estancia mínima: ${textoNoches(t.estanciaMinima)}`]),
];

/** Las que vienen primero; las que ya pasaron quedan plegadas, a un toque de repetirlas el año siguiente. */
export function ListaTemporadas({
  tarifas: { hoy, temporadas },
  tipos,
  enlaceNueva,
  enlaceTemporada,
  enlaceRepetir,
}: TarifasListas & EnlacesTemporadas) {
  const vigentes = temporadas.filter((t) => t.hasta >= hoy);
  const pasadas = temporadas.filter((t) => t.hasta < hoy).reverse();
  const ficha = (t: Temporada, accion: ReactNode) => (
    <Ficha
      key={t.temporadaId}
      titulo={t.nombre}
      insignias={
        t.desde <= hoy && hoy <= t.hasta ? (
          <InsigniaEstado tono="exito">Rige hoy</InsigniaEstado>
        ) : null
      }
      detalles={detallesDe(t, tipos, hoy)}
      accion={accion}
    />
  );
  return (
    <section aria-labelledby="titulo-temporadas" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-temporadas" className="font-titulo text-subtitulo font-semibold">
          Temporadas
        </h2>
        {vigentes.length > 0 ? enlaceNueva : null}
      </div>
      {vigentes.length > 0 ? (
        <ListaFichas etiqueta="Temporadas">
          {vigentes.map((t) => ficha(t, enlaceTemporada(t)))}
        </ListaFichas>
      ) : (
        <EstadoVacio
          nivel={3}
          icono="calendario"
          titulo={pasadas.length > 0 ? 'No hay temporadas por venir' : 'Aún no hay temporadas'}
          descripcion="Fin de año, Semana Santa, un puente: di qué noches son, cuánto valen y si piden una estancia mínima. El resto del año sigue el precio normal."
          accion={enlaceNueva}
        />
      )}
      {pasadas.length > 0 ? (
        <details className="group">
          <summary className="flex min-h-(--altura-control) cursor-pointer items-center gap-2 font-semibold text-primario">
            Temporadas pasadas ({pasadas.length})
            <Icono nombre="abajo" className="group-open:rotate-180" />
          </summary>
          <ListaFichas etiqueta="Temporadas pasadas" className="mt-2">
            {pasadas.map((t) => ficha(t, enlaceRepetir(t)))}
          </ListaFichas>
        </details>
      ) : null}
    </section>
  );
}
