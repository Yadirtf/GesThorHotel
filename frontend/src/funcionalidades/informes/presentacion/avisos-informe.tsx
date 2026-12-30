import { type ReactNode, useEffect, useState } from 'react';

import type { ErrorInforme } from '@/compartido/dominio/informe';
import { textoALas } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

const FALLA = {
  ocupado: [
    'El informe se está demorando',
    'Hay varios informes calculándose. Espera unos segundos y vuelve a intentarlo.',
  ],
  'sin-conexion': ['No pudimos conectar', 'Revisa tu internet y vuelve a intentarlo.'],
  'muy-seguido': ['Consultaste muchas veces seguidas', 'Espera un minuto y vuelve a intentarlo.'],
  'sin-permiso': [
    'Ya no puedes ver este informe',
    'Si lo necesitas, pídele al dueño que revise tu rol.',
  ],
  fechas: ['Revisa las fechas', 'Elige otras y vuelve a intentarlo.'],
  'no-encontrado': ['No lo encontramos', 'Puede que ya no esté en esta sede.'],
  inesperado: [
    'No pudimos cargar el informe',
    'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.',
  ],
} as const satisfies Record<ErrorInforme, readonly [string, string]>;
/** Esto no se arregla esperando. */
const GRAVES: readonly ErrorInforme[] = ['sin-conexion', 'inesperado'];
const SIN_REINTENTO: readonly ErrorInforme[] = ['sin-permiso', 'fechas', 'no-encontrado'];

/** No hay nada que mostrar. Con otras fechas o al reintentar puede haberlo. */
export function InformeFallido({
  causa,
  cargando,
  alReintentar,
}: {
  readonly causa: ErrorInforme;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const [titulo, detalle] = FALLA[causa];
  return (
    <Aviso tono={GRAVES.includes(causa) ? 'peligro' : 'advertencia'} titulo={titulo}>
      <p>{detalle}</p>
      {SIN_REINTENTO.includes(causa) ? null : (
        <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
          Reintentar
        </Boton>
      )}
    </Aviso>
  );
}

/** De cuándo son las cifras. No dice que se actualizan solas, porque no lo hacen. */
export function PieInforme({
  leidoEn,
  causa,
  cargando,
  alActualizar,
}: {
  readonly leidoEn: number;
  /** No se pudo actualizar: se ve lo de antes. */
  readonly causa: ErrorInforme | null;
  readonly cargando: boolean;
  readonly alActualizar: () => void;
}) {
  return (
    <div className="space-y-3">
      {causa && !cargando ? (
        <Aviso tono="advertencia" titulo="No pudimos actualizar">
          {FALLA[causa][1]} Mientras tanto, ves lo de {textoALas(leidoEn)}
        </Aviso>
      ) : null}
      <p className="text-pretty text-texto-suave">
        Calculado a {textoALas(leidoEn)} Estas cifras pueden cambiar si después se corrige una
        reserva o un pago de esos días.
      </p>
      <Boton variante="secundario" cargando={cargando} onClick={alActualizar}>
        Actualizar
      </Boton>
    </div>
  );
}

const DEMORA_MS = 3_000;
/** Encima de lo que carga. Guarda su sitio para no empujarlo al aparecer. */
export function DemoraInforme() {
  const [demora, setDemora] = useState(false);
  useEffect(() => {
    const reloj = window.setTimeout(() => {
      setDemora(true);
    }, DEMORA_MS);
    return () => {
      window.clearTimeout(reloj);
    };
  }, []);
  return (
    <p role="status" className="min-h-6 text-texto-suave">
      {demora ? 'Esto puede tardar unos segundos.' : ''}
    </p>
  );
}

export function SinPermisoDeInformes({ enlaceInicio }: { readonly enlaceInicio: ReactNode }) {
  return (
    <EstadoVacio
      nivel={1}
      icono="grafica"
      titulo="Los informes son del dueño, el administrador y el contador"
      descripcion="Si necesitas verlos, pídele al dueño que revise tu rol."
      accion={enlaceInicio}
    />
  );
}
