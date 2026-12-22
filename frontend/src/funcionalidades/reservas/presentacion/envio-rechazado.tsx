import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';

import type { Rechazo } from '../dominio/reserva';
import { textoRechazo } from './textos-precio';

/** Volver a llenarla no arregla nada: o ya quedó, o aquí no se puede reservar. */
const SIN_REMEDIO: ReadonlySet<Rechazo> = new Set(['id-en-uso', 'sede-inactiva', 'sin-permiso']);

const DESCARTAR: Confirmacion = {
  titulo: '¿Descartar esta reserva?',
  descripcion: 'No quedó guardada en el hotel. Se borrará lo que escribiste.',
  boton: 'Descartar',
  variante: 'peligro',
};

/** Por qué no quedó, y las dos salidas: arreglarla o descartarla. */
export function EnvioRechazado({
  resumen,
  rechazo,
  tipo,
  alRetomar,
  alDescartar,
}: {
  readonly resumen: ReactNode;
  readonly rechazo: Rechazo;
  readonly tipo: string;
  readonly alRetomar: () => void;
  readonly alDescartar: () => void;
}) {
  const [descartando, setDescartando] = useState(false);
  const { titulo, detalle } = textoRechazo(rechazo, tipo);
  const sinRemedio = SIN_REMEDIO.has(rechazo);
  const yaQuedo = rechazo === 'id-en-uso';
  return (
    <Aviso
      tono={yaQuedo ? 'info' : 'peligro'}
      titulo={yaQuedo ? titulo : `No quedó la reserva. ${titulo}`}
    >
      <p>{detalle}</p>
      {resumen}
      <div className="mt-3 flex flex-wrap gap-3">
        {sinRemedio ? (
          <Boton variante="secundario" onClick={alDescartar}>
            Entendido
          </Boton>
        ) : (
          <>
            <Boton onClick={alRetomar}>Retomar</Boton>
            <Boton
              variante="secundario"
              onClick={() => {
                setDescartando(true);
              }}
            >
              Descartar
            </Boton>
          </>
        )}
      </div>
      <DialogoConfirmar
        confirmacion={descartando ? DESCARTAR : null}
        cargando={false}
        alConfirmar={alDescartar}
        alCancelar={() => {
          setDescartando(false);
        }}
      />
    </Aviso>
  );
}
