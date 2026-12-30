import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { Dialogo } from '@/compartido/ui/dialogo';
import { type Identidad, MarcoIdentidad } from '@/funcionalidades/verificacion';

import { validarMotivo } from '../dominio/motivo';
import { MINUTOS_DE_VISITA } from '../dominio/visita';
import { useSoporte } from './contexto-soporte';
import { avisoDeEntrar, esTerminal, gastaElCodigo } from './textos-entrar';

interface Hotel {
  readonly hotelId: string;
  readonly razonSocial: string;
  /** La posición de la ficha en el historial. */
  readonly desde: number | null;
}

/** En la ficha de un cliente: entrar a ver sus pantallas sin poder cambiar nada (#118). Al abrirse, la app ya es ese hotel. */
export function EntrarComoHotel(hotel: Hotel) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton
        variante="secundario"
        className="max-w-full whitespace-normal"
        aria-haspopup="dialog"
        onClick={() => {
          setAbierto(true);
        }}
      >
        Entrar como el hotel
      </Boton>
      {abierto ? (
        <DialogoEntrar
          {...hotel}
          alCerrar={() => {
            setAbierto(false);
          }}
        />
      ) : null}
    </>
  );
}

function useEntrar({ hotelId, desde }: Hotel) {
  const { entrar, motivoAnterior } = useSoporte();
  const [motivo, setMotivo] = useState(() => motivoAnterior(hotelId));
  const [falta, setFalta] = useState<string>();
  const idZona = useId();
  const marcar = (texto: string | undefined) => {
    setFalta(texto);
    if (texto) document.getElementById(idZona)?.querySelector('input')?.focus();
    return texto === undefined;
  };
  const accion = useMutation({
    mutationFn: (identidad: Identidad) =>
      entrar({ hotelId, desde, motivo: motivo.trim(), identidad }),
    // La contraseña y el código no se quedan en memoria.
    gcTime: 0,
    onSuccess: (r) => {
      if (!r.ok && r.error.tipo === 'motivo') {
        marcar('Escríbelo de nuevo en una línea, con al menos 10 letras o números');
      }
    },
  });
  return {
    idZona,
    motivo,
    falta,
    escribir: (texto: string) => {
      setMotivo(texto);
      setFalta(undefined);
    },
    // Antes de escribir el código, que cambia cada 30 segundos.
    alDejarlo: () => {
      if (motivo.trim() !== '') setFalta(validarMotivo(motivo));
    },
    validar: () => marcar(validarMotivo(motivo)),
    entrando: accion.isPending,
    confirmar: accion.mutate,
    error: accion.data && !accion.data.ok ? accion.data.error : null,
  };
}

function DialogoEntrar({ alCerrar, ...hotel }: Hotel & { readonly alCerrar: () => void }) {
  const { razonSocial } = hotel;
  const e = useEntrar(hotel);
  const aviso = e.error && avisoDeEntrar(e.error);
  const titulo = `¿Entrar a ver ${razonSocial}?`;
  if (e.error && aviso && esTerminal(e.error)) {
    return (
      <Dialogo
        abierto
        alCerrar={alCerrar}
        titulo={titulo}
        acciones={<Boton onClick={alCerrar}>Cerrar</Boton>}
      >
        <Aviso tono="peligro" titulo={aviso.titulo}>
          {aviso.detalle}
        </Aviso>
      </Dialogo>
    );
  }
  return (
    <MarcoIdentidad
      abierto
      titulo={titulo}
      descripcion={`Verás sus pantallas por ${MINUTOS_DE_VISITA} minutos, sin poder cambiar nada ni ver los nombres de sus huéspedes. El dueño lo verá en Actividad, con el motivo.`}
      boton={e.entrando ? 'Entrando…' : 'Entrar a mirar'}
      cargando={e.entrando}
      bloquear
      aviso={e.entrando ? null : aviso}
      rechazo={e.error && gastaElCodigo(e.error) ? e.error : null}
      sinCodigos="Sin ellos no puedes entrar."
      validarAntes={e.validar}
      antes={
        <div id={e.idZona}>
          <Campo
            etiqueta="¿Por qué entras?"
            ayuda="Lo lee el dueño y no se puede borrar. No escribas datos de huéspedes. Ejemplo: La caja del martes no cuadra"
            name="motivo"
            autoComplete="off"
            data-foco-inicial
            aria-required
            value={e.motivo}
            error={e.falta}
            onBlur={e.alDejarlo}
            onChange={(evento) => {
              e.escribir(evento.target.value);
            }}
          />
        </div>
      }
      alConfirmar={e.confirmar}
      alCancelar={alCerrar}
    />
  );
}
