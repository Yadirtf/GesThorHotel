import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Pregunta as PreguntaAbierta } from '../dominio/envio-cancelar';
import type { ErrorBuscar, Reserva } from '../dominio/reserva';
import { AvisoHecha } from './aviso-desenlace';
import { useServicioReservas } from './contexto-reservas';
import { DialogoCancelar } from './dialogo-cancelar';
import { useCancelar } from './use-cancelar';

const NO_SE_ABRIO: Readonly<Record<ErrorBuscar, string>> = {
  'no-encontrada': 'Ya no está en esta sede.',
  'muy-seguido': 'Hiciste muchas consultas seguidas. Espera un minuto y vuelve a intentarlo.',
  'sin-permiso': 'Tu rol ya no ve las reservas. Pídele al dueño que lo revise.',
  'sin-conexion': 'Revisa tu internet y vuelve a intentarlo.',
  inesperado: 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.',
};

/**
 * Marcar que alguien no llegó desde una pantalla que solo tiene lo básico de su reserva: la lee, pregunta con el cobro a
 * la vista y cuenta cómo terminó. Solo con contraseña.
 */
export function useNoLlego({
  sedeId,
  hoy,
  alCambiar,
}: {
  readonly sedeId: string;
  readonly hoy: Fecha;
  /** Lo que se veía ya no es lo que hay. */
  readonly alCambiar: () => void;
}): {
  readonly pedir: (reservaId: string, habitacion: string) => void;
  /** La que se está leyendo para preguntar. */
  readonly buscando: string | null;
  readonly avisos: ReactNode;
  readonly pregunta: ReactNode;
} {
  const servicio = useServicioReservas();
  const cancelar = useCancelar(sedeId);
  const { pregunta, porRevisar, hecha } = cancelar;
  const [buscando, setBuscando] = useState<string | null>(null);
  const [fallo, setFallo] = useState<ErrorBuscar | null>(null);
  /** La que al abrirla ya estaba cancelada o marcada. */
  const [yaEstaba, setYaEstaba] = useState<Reserva | null>(null);

  const pedir = async (reservaId: string, habitacion?: string) => {
    if (buscando !== null) return;
    setBuscando(reservaId);
    setFallo(null);
    setYaEstaba(null);
    cancelar.olvidarHecha();
    const r = await servicio.porId(reservaId);
    setBuscando(null);
    if (!r.ok) {
      setFallo(r.error);
      if (r.error === 'no-encontrada') alCambiar();
    } else if (r.valor.cancelacion) {
      cancelar.resuelta(reservaId);
      setYaEstaba(r.valor);
    } else {
      cancelar.abrir({ reserva: r.valor, accion: 'no-llego', ...(habitacion && { habitacion }) });
    }
  };

  const terminada = hecha ?? yaEstaba;
  const avisar = useEffectEvent(alCambiar);
  useEffect(() => {
    if (terminada) avisar();
  }, [terminada]);

  return {
    pedir: (reservaId, habitacion) => void pedir(reservaId, habitacion),
    buscando,
    avisos: (
      <Avisos
        {...{ fallo, porRevisar, terminada, buscando }}
        alRevisar={(id, habitacion) => void pedir(id, habitacion)}
      />
    ),
    pregunta: pregunta && <Pregunta {...{ pregunta, cancelar, sedeId, hoy, alCambiar }} />,
  };
}

/** Lo que no se pudo abrir, lo que quedó sin saberse y lo que ya quedó. */
function Avisos({
  fallo,
  porRevisar,
  terminada,
  buscando,
  alRevisar,
}: Pick<ReturnType<typeof useCancelar>, 'porRevisar'> & {
  readonly fallo: ErrorBuscar | null;
  readonly terminada: Reserva | null;
  readonly buscando: string | null;
  readonly alRevisar: (reservaId: string, habitacion?: string) => void;
}) {
  return (
    <>
      {fallo ? (
        <ZonaEnfocada key={fallo}>
          <Aviso tono="peligro" titulo="No pudimos abrir la reserva">
            <p>{NO_SE_ABRIO[fallo]}</p>
          </Aviso>
        </ZonaEnfocada>
      ) : null}
      {porRevisar.map(({ reserva: { reservaId, numero }, habitacion, error }) => (
        <ZonaEnfocada key={`${reservaId}-${error ?? ''}`}>
          <Aviso tono="advertencia" titulo={`No sabemos si la reserva ${numero} quedó marcada`}>
            <p>Revísala antes de dar la habitación a otra persona.</p>
            <Boton
              variante="secundario"
              className="mt-3"
              cargando={buscando === reservaId}
              onClick={() => {
                alRevisar(reservaId, habitacion);
              }}
            >
              Revisar la reserva
            </Boton>
          </Aviso>
        </ZonaEnfocada>
      ))}
      {terminada ? (
        <ZonaEnfocada key={terminada.reservaId}>
          <AvisoHecha reserva={terminada} />
        </ZonaEnfocada>
      ) : null}
    </>
  );
}

function Pregunta({
  pregunta,
  cancelar,
  alCambiar,
  ...donde
}: {
  readonly pregunta: PreguntaAbierta;
  readonly cancelar: ReturnType<typeof useCancelar>;
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly alCambiar: () => void;
}) {
  return (
    <DialogoCancelar
      key={pregunta.reserva.reservaId}
      {...{ pregunta, ...donde }}
      conPin={false}
      // Aquí no hay una lista de reservas que releer: se relee la de llegadas, y las otras dudas siguen.
      cancelar={{ ...cancelar, actualizar: alCambiar }}
    />
  );
}
