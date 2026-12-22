import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';

import { pudoQuedar } from '../dominio/bandeja';
import type { Rechazo } from '../dominio/reserva';
import { textoRechazo } from './textos-precio';

/** Volver a llenarla no arregla nada: o ya quedó, o aquí no se puede reservar. */
const SIN_REMEDIO: ReadonlySet<Rechazo> = new Set([
  'id-en-uso',
  'incierta',
  'sede-inactiva',
  'sin-permiso',
]);

const DESCARTAR: Confirmacion = {
  titulo: '¿Descartar esta reserva?',
  descripcion: 'No quedó guardada en el hotel. Se borrará lo que escribiste.',
  boton: 'Descartar',
  variante: 'peligro',
};

const RETOMAR: Confirmacion = {
  titulo: 'Tienes otra reserva a medias',
  descripcion: 'Si retomas esta, se borra lo que llevas de la otra.',
  boton: 'Retomar esta',
  variante: 'primario',
};

/** Por qué no quedó, y las dos salidas: arreglarla o descartarla. */
export function EnvioRechazado({
  resumen,
  rechazo,
  tipo,
  hayOtra,
  alRetomar,
  alDescartar,
}: {
  readonly resumen: ReactNode;
  readonly rechazo: Rechazo;
  readonly tipo: string;
  readonly hayOtra: boolean;
  readonly alRetomar: () => void;
  readonly alDescartar: () => void;
}) {
  const [pregunta, setPregunta] = useState<Confirmacion | null>(null);
  const retomar = () => {
    if (hayOtra) setPregunta(RETOMAR);
    else alRetomar();
  };
  const { titulo, detalle } = textoRechazo(rechazo, tipo);
  return (
    <Aviso
      tono={rechazo === 'id-en-uso' ? 'info' : pudoQuedar(rechazo) ? 'advertencia' : 'peligro'}
      titulo={pudoQuedar(rechazo) ? titulo : `No quedó la reserva. ${titulo}`}
    >
      <p>{detalle}</p>
      {resumen}
      <div className="mt-3 flex flex-wrap gap-3">
        {SIN_REMEDIO.has(rechazo) ? (
          <Boton variante="secundario" onClick={alDescartar}>
            Entendido
          </Boton>
        ) : (
          <>
            <Boton onClick={retomar}>Retomar</Boton>
            <Boton
              variante="secundario"
              onClick={() => {
                setPregunta(DESCARTAR);
              }}
            >
              Descartar
            </Boton>
          </>
        )}
      </div>
      <DialogoConfirmar
        confirmacion={pregunta}
        cargando={false}
        alConfirmar={pregunta === RETOMAR ? alRetomar : alDescartar}
        alCancelar={() => {
          setPregunta(null);
        }}
      />
    </Aviso>
  );
}
