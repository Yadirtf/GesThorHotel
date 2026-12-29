import { type ReactNode, useId } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  loImpide,
  MOTIVOS_DE_CAMBIO,
  type PreparacionDeCambio,
} from '../../dominio/cambio-habitacion';
import type { MarcarLimpia } from '../llegada/seccion-habitacion';
import { SeccionACual } from './seccion-a-cual';
import { TEXTO_MOTIVO_DE_CAMBIO, textoNoCambio } from './textos-cambio-habitacion';
import { type CambioHabitacion, useCambioHabitacion } from './use-cambio-habitacion';
import type { useEnviarCambio } from './use-enviar-cambio';

const MOTIVOS = MOTIVOS_DE_CAMBIO.map((valor) => ({
  valor,
  texto: TEXTO_MOTIVO_DE_CAMBIO[valor],
}));

export interface EnlacesDelCambio {
  /** null si quien mira no marca habitaciones. */
  readonly marcarLimpia: MarcarLimpia | null;
  /** Donde se hace el check-out del anterior. */
  readonly enlaceSalidas: ReactNode;
  readonly enlaceCalendario: ReactNode;
}

/** Dos preguntas: a cuál y por qué. */
export function FormularioCambio({
  preparacion,
  propuesta,
  envio,
  releer,
  ...enlaces
}: EnlacesDelCambio & {
  readonly preparacion: PreparacionDeCambio;
  readonly propuesta: string | null;
  readonly envio: ReturnType<typeof useEnviarCambio>;
  readonly releer: () => Promise<void>;
}) {
  const cambio = useCambioHabitacion(preparacion, propuesta, envio);
  const { motivo, errores, refPantalla } = cambio;
  const mensajes = Object.values(errores);
  return (
    <div ref={refPantalla} className="space-y-6">
      <PorQueNo rechazo={envio.rechazo} />
      {mensajes.length > 1 ? <ResumenErrores mensajes={mensajes} formulario={refPantalla} /> : null}
      <div inert={envio.enviando} className="space-y-6">
        <Tarjeta aria-label="Habitación nueva">
          <SeccionACual {...enlaces} {...{ preparacion, cambio, releer }} />
        </Tarjeta>
        {preparacion.libres.length > 0 ? (
          <Tarjeta aria-label="Motivo">
            <GrupoOpciones
              titulo="¿Por qué se cambia?"
              enLista
              error={errores.motivo}
              opciones={MOTIVOS}
              elegida={motivo}
              alElegir={cambio.setMotivo}
            />
          </Tarjeta>
        ) : null}
      </div>
      {preparacion.libres.length > 0 ? (
        <Confirmar {...{ cambio }} deja={preparacion.habitacion.numero} />
      ) : null}
    </div>
  );
}

function Confirmar({
  cambio: {
    elegida,
    confirmar,
    envio: { enviando },
  },
  deja,
}: {
  readonly cambio: CambioHabitacion;
  /** La que deja. */
  readonly deja: string;
}) {
  const queQueda = useId();
  return (
    <BarraAcciones
      fija
      className="mx-0 px-4"
      estado={
        <p id={queQueda}>
          {elegida && !elegida.lista
            ? `La ${elegida.numero} aún no está lista.`
            : `La ${deja} queda por limpiar.`}
        </p>
      }
    >
      <Boton
        className="h-auto min-w-40 flex-1 py-2 whitespace-normal sm:flex-none"
        aria-describedby={queQueda}
        cargando={enviando}
        onClick={confirmar}
      >
        {enviando
          ? 'Cambiando…'
          : elegida
            ? `Pasar a la ${elegida.numero}`
            : 'Cambiar de habitación'}
      </Boton>
    </BarraAcciones>
  );
}

function PorQueNo({ rechazo }: Pick<ReturnType<typeof useEnviarCambio>, 'rechazo'>) {
  // Si ya no se puede cambiar a ninguna, lo dice la página entera.
  if (!rechazo || loImpide(rechazo.error)) return null;
  const { titulo, detalle } = textoNoCambio(rechazo.error, rechazo.numero);
  return (
    <ZonaEnfocada key={rechazo.error}>
      <Aviso tono="advertencia" titulo={titulo}>
        {detalle}
      </Aviso>
    </ZonaEnfocada>
  );
}
