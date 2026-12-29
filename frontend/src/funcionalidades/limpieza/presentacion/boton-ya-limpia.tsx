import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';

import type { ErrorLimpieza, EstadoLimpieza } from '../dominio/estado-limpieza';
import { useCasosLimpieza } from './contexto-limpieza';

const FALLOS: Readonly<Record<ErrorLimpieza['tipo'], string>> = {
  'sin-conexion': 'No sabemos si quedó. Revisa tu internet y vuelve a tocar.',
  inesperado: 'No sabemos si quedó. Vuelve a tocar en un momento.',
  'no-valida': 'No sabemos si quedó. Vuelve a tocar en un momento.',
  'sin-permiso': 'Tu rol no puede marcarla. Pídeselo a quien hace la limpieza.',
  'no-esta': 'Ya no está en el inventario.',
  'no-es-tuya': 'Ya no está en tu lista.',
  'otro-dia': 'Era de otro día. Mira cómo está hoy.',
  'cambio-otro': 'Otra persona la cambió primero. Mira cómo quedó.',
};

/** Marcarla limpia sin ir a Limpieza, desde donde se la va a entregar (#98). */
export function BotonYaLimpia({
  habitacion: { habitacionId, numero, estado },
  alQuedar,
}: {
  readonly habitacion: {
    readonly habitacionId: string;
    readonly numero: string;
    readonly estado: EstadoLimpieza;
  };
  /** También si falló: puede que ya esté de otra forma. */
  readonly alQuedar: () => Promise<void>;
}) {
  const casos = useCasosLimpieza();
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<ErrorLimpieza['tipo'] | null>(null);
  const marcar = async () => {
    setEnviando(true);
    setFallo(null);
    const r = await casos.cambiar({ habitacionId, numero, antes: estado, nuevo: 'limpia' });
    await alQuedar();
    setEnviando(false);
    if (!r.ok) setFallo(r.error.tipo);
  };
  return (
    <>
      <Boton
        variante="secundario"
        cargando={enviando}
        aria-label={`Ya está limpia la ${numero}`}
        onClick={() => void marcar()}
      >
        Ya está limpia
      </Boton>
      {fallo ? (
        <p role="alert" className="w-full text-peligro-texto">
          {FALLOS[fallo]}
        </p>
      ) : null}
    </>
  );
}
