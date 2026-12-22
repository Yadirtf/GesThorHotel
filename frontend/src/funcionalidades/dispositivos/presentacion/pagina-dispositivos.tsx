import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { useSesion } from '@/funcionalidades/sesion';

import { AvisoErrorDispositivos } from './aviso-error-dispositivos';
import { DialogoMarcar } from './dialogo-marcar';
import { ListaDispositivos } from './lista-dispositivos';
import { useDispositivos } from './use-dispositivos';

export interface PropiedadesPaginaDispositivos {
  readonly acceso: AccesoListo;
  readonly enlaceEquipo: ReactNode;
}

/** Marcar el dispositivo que se tiene delante, ver los de la sede y quitar el que ya no se usa (#203). */
export function PaginaDispositivos({ acceso, enlaceEquipo }: PropiedadesPaginaDispositivos) {
  const { sede } = acceso;
  const consulta = useDispositivos(sede.sedeId);
  const [marcando, setMarcando] = useState(false);
  const [hecho, setHecho] = useState<PropiedadesLogrado | null>(null);
  const datos = consulta.data;
  const lista = datos?.ok ? datos.valor : [];
  return (
    <>
      <EncabezadoPagina
        antetitulo="Equipo"
        titulo="Dispositivos compartidos"
        descripcion="El computador, la tableta o el celular que usan varias personas del turno. Si nadie lo usa durante 15 minutos, la sesión se cierra sola. Recepción y camareras pueden entrar aquí con un PIN, que crean en Tu cuenta."
        acciones={enlaceEquipo}
      />
      {hecho ? <Logrado key={hecho.texto} {...hecho} /> : null}
      {!datos ? (
        <CargandoFichas etiqueta="Cargando los dispositivos" />
      ) : !datos.ok ? (
        <AvisoErrorDispositivos error={datos.error} reintentar={() => void consulta.refetch()} />
      ) : (
        <>
          {lista.some((d) => d.esEste) ? null : (
            <EsteDispositivo
              sede={sede.nombre}
              alMarcar={() => {
                setHecho(null);
                setMarcando(true);
              }}
            />
          )}
          {lista.length > 0 ? (
            <ListaDispositivos
              sedeId={sede.sedeId}
              dispositivos={lista}
              alQuitar={(nombre) => {
                setHecho({ texto: `${nombre} ya no es compartido` });
              }}
            />
          ) : null}
        </>
      )}
      <DialogoMarcar
        sede={sede}
        abierto={marcando}
        alCerrar={() => {
          setMarcando(false);
        }}
        alMarcar={() => {
          setHecho(YA_ES_COMPARTIDO);
        }}
      />
    </>
  );
}

interface PropiedadesLogrado {
  readonly texto: string;
  readonly detalle?: string;
}
const YA_ES_COMPARTIDO: PropiedadesLogrado = {
  texto: 'Este dispositivo ya es compartido',
  detalle:
    'Si nadie lo usa durante 15 minutos, la sesión se cierra sola. Avisamos un minuto antes.',
};

function Logrado({ texto, detalle }: PropiedadesLogrado) {
  return (
    <ZonaEnfocada>
      <Aviso tono="exito" titulo={texto}>
        {detalle ? <p>{detalle}</p> : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

function EsteDispositivo({
  sede,
  alMarcar,
}: {
  readonly sede: string;
  readonly alMarcar: () => void;
}) {
  const { sesion } = useSesion();
  // Compartido en otra sede, o el navegador perdió la marca: en los dos casos queda solo aquí.
  const yaCompartido = sesion.estado === 'activa' && sesion.perfil.dispositivo !== null;
  return (
    <Tarjeta aria-label="Este dispositivo" className="space-y-4">
      <p>
        {yaCompartido
          ? `Este dispositivo es compartido, pero no está en la lista de ${sede}. Si lo marcas, quedará solo en esta sede.`
          : 'Este dispositivo no es compartido. Márcalo solo si es del hotel y se queda en la sede.'}
      </p>
      <Boton className="max-w-full whitespace-normal" onClick={alMarcar}>
        Marcar como compartido
      </Boton>
    </Tarjeta>
  );
}
