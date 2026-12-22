import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { AvisoErrorPin } from './aviso-error-pin';
import { DialogoPin } from './dialogo-pin';
import { QuitarPin } from './quitar-pin';
import { useMiPin } from './use-pin';

const GUARDADO = {
  titulo: 'Tu PIN quedó guardado',
  detalle:
    'En un dispositivo compartido, toca «Cambiar de persona», elige tu nombre y escribe tu PIN.',
};
const QUITADO = { titulo: 'Ya no tienes PIN', detalle: 'Entras siempre con tu contraseña.' };

/** «Tu PIN» en Tu cuenta (#66). Quien entra con código no lo usa: para esa persona ni aparece. */
export function SeccionPin() {
  const consulta = useMiPin();
  const datos = consulta.data;
  if (!datos) return <EsqueletoTexto lineas={3} />;
  if (!datos.ok) {
    return (
      <AvisoErrorPin error={datos.error} titulo="No pudimos cargar tu PIN">
        <Boton variante="secundario" className="mt-3" onClick={() => void consulta.refetch()}>
          Reintentar
        </Boton>
      </AvisoErrorPin>
    );
  }
  return datos.valor.disponible ? <TarjetaPin activo={datos.valor.activo} /> : null;
}

function AvisoHecho({ titulo, detalle }: typeof GUARDADO) {
  return (
    <ZonaEnfocada key={titulo}>
      <Aviso tono="exito" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    </ZonaEnfocada>
  );
}

function TarjetaPin({ activo }: { readonly activo: boolean }) {
  const [abierto, setAbierto] = useState<'definir' | 'quitar' | null>(null);
  const [hecho, setHecho] = useState<typeof GUARDADO | null>(null);
  const terminar = (texto: typeof GUARDADO) => {
    setAbierto(null);
    setHecho(texto);
  };
  const abrir = (cual: 'definir' | 'quitar') => () => {
    setHecho(null);
    setAbierto(cual);
  };
  return (
    <Tarjeta aria-labelledby="titulo-pin" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-pin" className="font-titulo text-subtitulo font-semibold">
          Tu PIN
        </h2>
        <InsigniaEstado tono={activo ? 'exito' : 'neutro'}>
          {activo ? 'Activo' : 'Sin PIN'}
        </InsigniaEstado>
      </div>
      {hecho ? <AvisoHecho {...hecho} /> : null}
      <p className="text-texto-suave">
        Con 6 números cambias de persona en el computador o la tableta que comparte tu turno, sin
        escribir la contraseña.
      </p>
      <div className="flex flex-wrap gap-3">
        <Boton variante={activo ? 'secundario' : 'primario'} onClick={abrir('definir')}>
          {activo ? 'Cambiar PIN' : 'Crear PIN'}
        </Boton>
        {activo ? (
          <Boton variante="secundario" onClick={abrir('quitar')}>
            Quitar PIN
          </Boton>
        ) : null}
      </div>
      {abierto === 'definir' ? (
        <DialogoPin
          cambia={activo}
          alCerrar={() => {
            setAbierto(null);
          }}
          alGuardar={() => {
            terminar(GUARDADO);
          }}
        />
      ) : null}
      {abierto === 'quitar' ? (
        <QuitarPin
          alCerrar={() => {
            setAbierto(null);
          }}
          alQuitar={() => {
            terminar(QUITADO);
          }}
        />
      ) : null}
    </Tarjeta>
  );
}
