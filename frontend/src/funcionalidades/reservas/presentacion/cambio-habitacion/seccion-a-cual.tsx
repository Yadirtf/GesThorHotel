import { type ReactNode, useState } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { RejillaOpciones } from '@/compartido/ui/rejilla-opciones';

import { libresPorTipo, type PreparacionDeCambio } from '../../dominio/cambio-habitacion';
import { hoyEnElHotel } from '../../dominio/estadia';
import { seEntregaYa } from '../../dominio/sin-reserva';
import type { MarcarLimpia } from '../llegada/seccion-habitacion';
import { EstadoElegida } from '../sin-reserva/estado-elegida';
import { opcionDe } from '../sin-reserva/grupos-de-habitaciones';
import { VerLasDemas } from '../sin-reserva/ver-las-demas';
import type { CambioHabitacion } from './use-cambio-habitacion';

const TITULO = '¿A cuál pasa?';

/** Las libres hasta que se va: primero las de su mismo tipo, y las que falta limpiar a un toque. */
export function SeccionACual({
  preparacion,
  cambio: { elegida, perdida, noSirvio, errores, elegir },
  marcarLimpia,
  enlaceSalidas,
  enlaceCalendario,
  releer,
}: {
  readonly preparacion: PreparacionDeCambio;
  readonly cambio: CambioHabitacion;
  /** null si quien mira no marca habitaciones. */
  readonly marcarLimpia: MarcarLimpia | null;
  readonly enlaceSalidas: ReactNode;
  readonly enlaceCalendario: ReactNode;
  readonly releer: () => Promise<void>;
}) {
  const { libres, reserva } = preparacion;
  const [todas, setTodas] = useState(false);
  if (libres.length === 0) {
    return <SinLibres {...{ reserva, enlaceCalendario }} />;
  }
  const faltan = libres.filter((h) => !seEntregaYa(h));
  const ningunaLista = faltan.length === libres.length;
  const conTodas = todas || ningunaLista;
  const grupos = libresPorTipo(preparacion)
    .map(({ tipoId, nombre, habitaciones }) => ({
      ...{ clave: tipoId, titulo: nombre },
      opciones: habitaciones
        .filter((h) => conTodas || seEntregaYa(h) || h === elegida)
        .map((h) => opcionDe(h, nombre)),
    }))
    .filter(({ opciones }) => opciones.length > 0);
  return (
    <div className="space-y-4">
      <NoEsa {...{ perdida, noSirvio }} />
      {ningunaLista ? (
        <Aviso tono="info" titulo="Ninguna está lista todavía">
          Elige una y pide que la limpien. Aquí verás cuando quede.
        </Aviso>
      ) : null}
      <RejillaOpciones
        titulo={TITULO}
        ayuda="El precio no cambia."
        error={errores.habitacion}
        grupos={grupos}
        completa={todas}
        elegida={elegida?.habitacionId ?? null}
        alElegir={elegir}
      />
      <EstadoElegida {...{ elegida, marcarLimpia, enlaceSalidas, releer }} />
      {!ningunaLista && faltan.length > 0 ? (
        <VerLasDemas {...{ todas, setTodas }} cuantas={faltan.length} />
      ) : null}
    </div>
  );
}

const SinLibres = ({
  reserva: { salida, personas },
  enlaceCalendario,
}: {
  readonly reserva: PreparacionDeCambio['reserva'];
  readonly enlaceCalendario: ReactNode;
}) => (
  <GrupoCampos titulo={TITULO}>
    <EstadoVacio
      nivel={3}
      icono="cama"
      titulo="No hay otra habitación libre"
      descripcion={`Ninguna está libre hasta el ${textoDiaSemana(salida, hoyEnElHotel())} con espacio para ${textoPersonas(personas)}.`}
      accion={enlaceCalendario}
    />
  </GrupoCampos>
);

/** La que se quería ya no se puede. */
const NoEsa = ({ perdida, noSirvio }: Pick<CambioHabitacion, 'perdida' | 'noSirvio'>) =>
  perdida || noSirvio ? (
    <Aviso
      tono="advertencia"
      titulo={perdida ? `La ${perdida} ya no está libre` : 'No puede pasar a la que señalaste'}
    >
      {perdida ? 'Elige otra.' : 'Está ocupada alguna de esas noches o no caben todos. Elige otra.'}
    </Aviso>
  ) : null;
