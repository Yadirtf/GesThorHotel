import { useEffect, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { CasillaFicha, RejillaFichas } from '@/compartido/ui/rejilla-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorReparto, HabitacionReparto, Reparto } from '../dominio/reparto';
import { GrupoRepartido, idRepartida } from './grupo-repartido';
import { HojaMover } from './hoja-mover';
import { seReabre, textoFallo, textoRecienPropuestas } from './textos-reparto';
import { type GrupoDelReparto, useRepartir } from './use-repartir';

export interface PropiedadesEditorReparto {
  readonly reparto: Reparto;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (hecho: string) => void;
  readonly alReabrir: () => void;
}

/** Elegir quiénes limpian y ajustar la propuesta. Nada se guarda hasta el botón de abajo. */
export function EditorReparto({
  reparto,
  alPendiente,
  alGuardar,
  alReabrir,
}: PropiedadesEditorReparto) {
  const r = useRepartir(reparto, { alPendiente, alGuardar });
  const { personas } = reparto;
  return (
    <>
      {r.fallo ? <FalloAlGuardar fallo={r.fallo} alReabrir={alReabrir} /> : null}
      <GrupoCampos
        titulo="¿Quiénes limpian hoy?"
        ayuda="Al marcar o quitar a alguien, lo que falta por limpiar se vuelve a repartir."
        error={r.elegidas.length === 0 ? 'Elige al menos a una persona' : undefined}
        className="scroll-mt-24"
      >
        <RejillaFichas
          etiqueta="Personas"
          className="grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))]"
        >
          {personas.map(({ miembroId, nombre }) => (
            <CasillaFicha
              key={miembroId}
              etiqueta={nombre}
              checked={r.elegidas.includes(miembroId)}
              onChange={({ target }) => {
                r.elegir(miembroId, target.checked);
              }}
            />
          ))}
        </RejillaFichas>
      </GrupoCampos>
      {r.recienPropuestas > 0 ? <p>{textoRecienPropuestas(r.recienPropuestas)}</p> : null}
      <Grupos
        grupos={r.grupos}
        todas={personas}
        personas={personas.filter((p) => r.elegidas.includes(p.miembroId))}
        alMover={r.mover}
      />
      <BarraAcciones fija estado={estadoBarra(r)} className="mx-0 px-0">
        <Boton
          className="flex-1 sm:flex-none"
          cargando={r.guardando}
          onClick={() => {
            if (r.elegidas.length > 0) void r.guardar();
            else document.querySelector<HTMLElement>('main [data-invalido]')?.focus();
          }}
        >
          {r.guardando ? 'Guardando…' : 'Guardar reparto'}
        </Boton>
      </BarraAcciones>
    </>
  );
}

const estadoBarra = ({
  elegidas,
  sinGuardar,
  resumen,
}: Pick<ReturnType<typeof useRepartir>, 'elegidas' | 'sinGuardar' | 'resumen'>): string => {
  if (elegidas.length === 0) return 'Elige quiénes limpian';
  return sinGuardar ? `Sin guardar · ${resumen}` : resumen;
};

function FalloAlGuardar({
  fallo,
  alReabrir,
}: {
  readonly fallo: ErrorReparto;
  readonly alReabrir: () => void;
}) {
  const [titulo, detalle] = textoFallo(fallo);
  return (
    <ZonaEnfocada>
      <Aviso tono={seReabre(fallo) ? 'advertencia' : 'peligro'} titulo={titulo}>
        <p>{detalle}</p>
        {seReabre(fallo) ? (
          <Boton variante="secundario" className="mt-3" onClick={alReabrir}>
            {fallo.tipo === 'otro-dia' ? 'Repartir las de hoy' : 'Ver cómo quedó'}
          </Boton>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

function Grupos({
  grupos,
  todas,
  personas,
  alMover,
}: {
  readonly grupos: readonly GrupoDelReparto[];
  readonly todas: Reparto['personas'];
  /** Quienes limpian hoy. */
  readonly personas: Reparto['personas'];
  readonly alMover: (habitacionId: string, miembroId: string | null) => void;
}) {
  const [abierta, setAbierta] = useState<HabitacionReparto | null>(null);
  const [movida, setMovida] = useState<{ readonly id: string; readonly texto: string } | null>(
    null,
  );
  // Cambia de grupo, así que es otra ficha: el foco va con ella.
  useEffect(() => {
    if (movida) document.getElementById(idRepartida(movida.id))?.focus();
  }, [movida]);
  const laTiene =
    grupos.find((g) => g.habitaciones.some((h) => h.habitacionId === abierta?.habitacionId))
      ?.miembroId ?? null;
  return (
    <>
      {grupos.map((grupo) => (
        <GrupoRepartido key={grupo.miembroId ?? 'nadie'} grupo={grupo} alAbrir={setAbierta} />
      ))}
      <p role="status" className="sr-only">
        {movida?.texto}
      </p>
      <HojaMover
        habitacion={abierta}
        laTiene={laTiene}
        todas={todas}
        personas={personas}
        alCerrar={() => {
          setAbierta(null);
        }}
        alMover={(miembroId) => {
          if (!abierta) return;
          const a = personas.find((p) => p.miembroId === miembroId)?.nombre;
          alMover(abierta.habitacionId, miembroId);
          setMovida({
            id: abierta.habitacionId,
            texto: `La ${abierta.numero} ${a ? `la limpia ${a}` : 'quedó sin asignar'}`,
          });
          setAbierta(null);
        }}
      />
    </>
  );
}
