import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { FiltroFichas } from '@/compartido/ui/filtro-fichas';
import { useMedio } from '@/compartido/ui/use-medio';
import type { Calendario } from '@/funcionalidades/calendario';
import { useNoLlego } from '@/funcionalidades/reservas';

import { type Lista, LISTAS, type Turno, type VistaLlegadas } from '../dominio/turno';
import type { EnlacesFila } from './fichas';
import { LlegabanAyer, Llegan, Salen } from './secciones';
import { TITULOS } from './textos-llegadas';

export interface PropiedadesListas extends EnlacesFila {
  readonly sedeId: string;
  readonly vista: VistaLlegadas;
  readonly alCambiar: (vista: VistaLlegadas) => void;
  /** null: ya entró con su contraseña. */
  readonly alPedirContrasena: (() => void) | null;
}

/** Con pantalla ancha, llegadas y salidas a la par; en el celular, una lista a la vez. */
export function ListasDelTurno({
  turno,
  calendario: { hoy, tipos },
  refrescar,
  sedeId,
  vista,
  alCambiar,
  siNadie,
  ...resto
}: PropiedadesListas & {
  readonly turno: Turno;
  readonly calendario: Calendario;
  readonly refrescar: () => void;
  /** En vez de tres listas vacías. */
  readonly siNadie: ReactNode;
}) {
  const ancha = useMedio('(min-width: 64rem)');
  const noLlego = useNoLlego({ sedeId, hoy, alCambiar: refrescar });
  const elegida: Lista = vista.ver ?? 'llegan';
  const nadie = LISTAS.every((lista) => turno[DE_LISTA[lista]].length === 0);
  const comunes = { ...resto, turno, hoy, tipos };
  const deAyer = <LlegabanAyer {...comunes} noLlego={noLlego} />;
  return (
    <>
      {noLlego.avisos}
      {nadie ? (
        siNadie
      ) : ancha ? (
        <div className="grid grid-cols-2 items-start gap-x-6 gap-y-8">
          {turno.llegabanAyer.length > 0 ? <IrAAyer cuantos={turno.llegabanAyer.length} /> : null}
          <Llegan {...comunes} />
          <Salen {...comunes} />
          {turno.llegabanAyer.length > 0 ? <div className="col-span-2">{deAyer}</div> : null}
        </div>
      ) : (
        <div className="space-y-6">
          <FiltroFichas
            etiqueta="Qué lista ver"
            opciones={LISTAS.map((valor) => ({
              ...{ valor, texto: TITULOS[valor], cantidad: turno[DE_LISTA[valor]].length },
            }))}
            elegida={elegida}
            alElegir={(valor) => {
              alCambiar(valor === 'salen' || valor === 'ayer' ? { ver: valor } : {});
            }}
          />
          {elegida === 'llegan' ? <Llegan {...comunes} /> : null}
          {elegida === 'salen' ? <Salen {...comunes} /> : null}
          {elegida === 'ayer' ? deAyer : null}
        </div>
      )}
      {noLlego.pregunta}
    </>
  );
}
const DE_LISTA = { llegan: 'llegan', salen: 'salen', ayer: 'llegabanAyer' } as const;

/** Quedan debajo de todas las de hoy: sin esto no se sabría que hay algo por revisar. */
function IrAAyer({ cuantos }: { readonly cuantos: number }) {
  return (
    <Boton
      variante="secundario"
      className="col-span-2 justify-self-start"
      onClick={() => {
        const titulo = document.getElementById('lista-ayer');
        titulo?.scrollIntoView({ block: 'start' });
        titulo?.focus({ preventScroll: true });
      }}
    >
      Ver quién llegaba ayer: {cuantos}
    </Boton>
  );
}
