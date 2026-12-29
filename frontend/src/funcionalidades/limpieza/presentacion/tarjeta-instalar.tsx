import { useId, useState, useSyncExternalStore } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { useCasosLimpieza } from './contexto-limpieza';
import { volverA } from './use-trabajo-limpieza';

const PASOS_IPHONE = [
  <>
    Toca <strong>Compartir</strong> <Icono nombre="compartir" className="inline" /> en tu navegador.
  </>,
  <>
    Elige <strong>Agregar a inicio</strong> y luego <strong>Agregar</strong>.
  </>,
  <>Abre GesThor desde tu pantalla de inicio y entra una vez, donde haya señal.</>,
];

/** Ofrece poner la app en el celular (#104). Quien llama decide cuándo no estorba. */
export function TarjetaInstalar({ visible }: { readonly visible: boolean }) {
  const { celular } = useCasosLimpieza();
  const como = useSyncExternalStore(celular.suscribir, celular.comoInstalar);
  const [verPasos, setVerPasos] = useState(false);
  const id = useId();
  // Con los pasos abiertos no se quita, aunque falle una lectura.
  if (como === null || !(visible || verPasos)) return null;
  return (
    <Tarjeta aria-labelledby={id} className="flex flex-col gap-4">
      <div className="space-y-1.5">
        <h2 id={id} className="font-titulo text-subtitulo font-semibold">
          Ten tus habitaciones a la mano
        </h2>
        <p className="text-texto-suave">
          Pon GesThor en tu celular y ábrelo con un toque, aunque no haya señal.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Boton
          variante="secundario"
          className="max-w-full py-2 whitespace-normal"
          onClick={() => {
            if (como === 'iphone') setVerPasos(true);
            else {
              // La tarjeta se va con su botón: el foco no puede quedar en el aire.
              volverA(null);
              void celular.instalar();
            }
          }}
        >
          Poner en mi celular
        </Boton>
        <Boton
          variante="fantasma"
          onClick={() => {
            volverA(null);
            celular.ahoraNo();
          }}
        >
          Ahora no
        </Boton>
      </div>
      <HojaInferior
        abierto={verPasos}
        alCerrar={() => {
          setVerPasos(false);
        }}
        titulo="Pon GesThor en tu iPhone"
      >
        <ol className="list-decimal space-y-3 pl-6">
          {PASOS_IPHONE.map((paso, i) => (
            <li key={i}>{paso}</li>
          ))}
        </ol>
      </HojaInferior>
    </Tarjeta>
  );
}
