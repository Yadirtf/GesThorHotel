import type { Resultado } from '@gesthor/dominio';
import { useEffect, useRef, type SyntheticEvent } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { Contador } from '@/compartido/ui/contador';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { CasillaFicha, RejillaFichas } from '@/compartido/ui/rejilla-fichas';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import {
  AMENIDADES,
  CLASES_CAMA,
  type DatosTipo,
  type ErrorInventario,
  MAXIMO_CAPACIDAD,
  MAXIMO_POR_CLASE,
  type TipoHabitacion,
} from '../dominio/inventario';
import { PUNTOS_DE_PARTIDA } from '../dominio/tipos';
import { AvisoDeFallo, errorDe } from './aviso-error-inventario';
import { ETIQUETA_AMENIDAD, etiquetaCama, textoCamas } from './textos-inventario';
import { type FormularioTipoVivo, useFormularioTipo } from './use-formulario-tipo';
import { useAccionInventario } from './use-inventario';

export interface PropiedadesFormularioTipo {
  readonly sedeId: string;
  /** null al crear: ofrece puntos de partida. */
  readonly previo: TipoHabitacion | null;
  /** Al crear uno del que ya se sabe el nombre (venía en un Excel). */
  readonly nombreInicial?: string;
  readonly textoBoton: string;
  readonly guardar: (datos: DatosTipo) => Promise<Resultado<TipoHabitacion, ErrorInventario>>;
  readonly alGuardar: (tipo: TipoHabitacion) => void;
  /** Si salir perdería lo escrito. */
  readonly alPendiente?: ((pendiente: boolean) => void) | undefined;
}

/** Cómo es un tipo de habitación: nombre, camas, cuántas personas caben y qué incluye. */
export function FormularioTipo({
  sedeId,
  previo,
  nombreInicial,
  textoBoton,
  guardar,
  alGuardar,
  alPendiente,
}: PropiedadesFormularioTipo) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const formulario = useFormularioTipo(previo, nombreInicial);
  const accion = useAccionInventario(sedeId, guardar);
  const { datos, cambio } = formulario;
  useEffect(() => {
    alPendiente?.(cambio);
    return () => alPendiente?.(false);
  }, [cambio, alPendiente]);
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    accion.mutate(datos, {
      onSuccess: (r) => {
        if (r.ok) alGuardar(r.valor);
        else enfocarPrimerError(refFormulario.current);
      },
    });
  };
  return (
    <Tarjeta aria-label="Datos del tipo" className="space-y-6">
      <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} conFormulario />
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-8">
        {previo ? null : <PuntosDePartida formulario={formulario} />}
        <Campo
          etiqueta="Nombre"
          ayuda="Como lo dices en recepción: Matrimonial, Familiar, Cabaña…"
          autoComplete="off"
          maxLength={60}
          aria-required
          value={datos.nombre}
          error={errorDe(accion.data, 'nombre')}
          onChange={(e) => {
            formulario.setNombre(e.target.value);
          }}
        />
        <CamasYPersonas formulario={formulario} resultado={accion.data} />
        <Incluye formulario={formulario} />
        <BarraAcciones fija>
          <Boton type="submit" className="flex-1 sm:flex-none" cargando={accion.isPending}>
            {accion.isPending ? 'Guardando…' : textoBoton}
          </Boton>
        </BarraAcciones>
      </form>
    </Tarjeta>
  );
}

function PuntosDePartida({ formulario }: { readonly formulario: FormularioTipoVivo }) {
  const elegidas = textoCamas(formulario.datos.camas);
  return (
    <GrupoCampos titulo="Empieza con una parecida" ayuda="Después ajustas lo que haga falta.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PUNTOS_DE_PARTIDA.map((punto) => (
          <Boton
            key={punto.nombre}
            variante="secundario"
            aria-pressed={textoCamas(punto.camas) === elegidas}
            className="flex-col gap-0 px-2 py-2 whitespace-normal aria-pressed:border-primario aria-pressed:bg-superficie-alterna"
            onClick={() => {
              formulario.partirDe(punto);
            }}
          >
            {punto.nombre}
            <span className="text-detalle font-normal text-texto-suave">
              {textoCamas(punto.camas)}
            </span>
          </Boton>
        ))}
      </div>
    </GrupoCampos>
  );
}

function CamasYPersonas({
  formulario,
  resultado,
}: {
  readonly formulario: FormularioTipoVivo;
  readonly resultado: Resultado<unknown, ErrorInventario> | undefined;
}) {
  const { datos } = formulario;
  return (
    <>
      <GrupoCampos titulo="¿Qué camas tiene?" error={errorDe(resultado, 'camas')}>
        <div className="grid gap-x-10 gap-y-1 sm:grid-cols-2">
          {CLASES_CAMA.map((clase) => (
            <Contador
              key={clase}
              etiqueta={etiquetaCama(clase)}
              cantidad={datos.camas[clase] ?? 0}
              maximo={MAXIMO_POR_CLASE}
              alCambiar={(n) => {
                formulario.ponerCamas(clase, n);
              }}
            />
          ))}
        </div>
      </GrupoCampos>
      <GrupoCampos
        titulo="¿Cuántas personas caben?"
        ayuda="Lo calculamos con las camas. Cámbialo si en la práctica son más o menos."
        error={errorDe(resultado, 'capacidad')}
      >
        <Contador
          className="sm:max-w-60"
          etiqueta="Personas"
          cantidad={datos.capacidad}
          minimo={1}
          maximo={MAXIMO_CAPACIDAD}
          alCambiar={formulario.setCapacidad}
        />
      </GrupoCampos>
    </>
  );
}

function Incluye({ formulario }: { readonly formulario: FormularioTipoVivo }) {
  return (
    <GrupoCampos
      titulo="¿Qué incluye? (opcional)"
      ayuda="Solo lo que hay dentro de la habitación, no lo que es de todo el hotel."
    >
      <RejillaFichas
        etiqueta="Lo que incluye"
        className="grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]"
      >
        {AMENIDADES.map((amenidad) => (
          <CasillaFicha
            key={amenidad}
            etiqueta={ETIQUETA_AMENIDAD[amenidad]}
            checked={formulario.datos.amenidades.includes(amenidad)}
            onChange={() => {
              formulario.alternar(amenidad);
            }}
          />
        ))}
      </RejillaFichas>
    </GrupoCampos>
  );
}
