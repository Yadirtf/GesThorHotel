import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { Dispositivo } from '../dominio/dispositivo';
import { AvisoErrorDispositivos } from './aviso-error-dispositivos';
import { useCasosDispositivos } from './contexto-dispositivos';
import { useAccionDispositivos } from './use-dispositivos';

const FECHA = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export interface PropiedadesListaDispositivos {
  readonly sedeId: string;
  readonly dispositivos: readonly Dispositivo[];
  readonly alQuitar: (nombre: string) => void;
}

export function ListaDispositivos({
  sedeId,
  dispositivos,
  alQuitar,
}: PropiedadesListaDispositivos) {
  const [porQuitar, setPorQuitar] = useState<Dispositivo | null>(null);
  return (
    <section aria-labelledby="titulo-marcados" className="space-y-3">
      <h2 id="titulo-marcados" className="font-titulo text-subtitulo font-semibold">
        Marcados en esta sede ({dispositivos.length})
      </h2>
      <ListaFichas etiqueta="Dispositivos compartidos">
        {dispositivos.map((d) => (
          <Ficha
            key={d.id}
            titulo={d.nombre}
            insignias={
              d.esEste ? <InsigniaEstado tono="exito">Este dispositivo</InsigniaEstado> : null
            }
            detalles={[
              <span key="vence" className="tabular-nums">
                Compartido hasta el {FECHA.format(d.venceEn)}
              </span>,
            ]}
            accion={
              <Boton
                variante="secundario"
                aria-label={`Quitar ${d.nombre}`}
                onClick={() => {
                  setPorQuitar(d);
                }}
              >
                Quitar
              </Boton>
            }
          />
        ))}
      </ListaFichas>
      <DialogoQuitar
        sedeId={sedeId}
        dispositivo={porQuitar}
        alCerrar={() => {
          setPorQuitar(null);
        }}
        alQuitar={alQuitar}
      />
    </section>
  );
}

function DialogoQuitar({
  sedeId,
  dispositivo,
  alCerrar,
  alQuitar,
}: Pick<PropiedadesListaDispositivos, 'sedeId' | 'alQuitar'> & {
  readonly dispositivo: Dispositivo | null;
  readonly alCerrar: () => void;
}) {
  const casos = useCasosDispositivos();
  const quitar = useAccionDispositivos(sedeId, casos.quitar, () => {
    alCerrar();
    if (dispositivo) alQuitar(dispositivo.nombre);
  });
  const cerrar = () => {
    quitar.reset();
    alCerrar();
  };
  return (
    <DialogoConfirmar
      confirmacion={
        dispositivo && {
          titulo: `¿Quitar ${dispositivo.nombre}?`,
          descripcion: dispositivo.esEste
            ? 'Las sesiones que se abran aquí ya no se cerrarán solas a los 15 minutos sin uso. La tuya sigue abierta.'
            : 'Se cerrará la sesión que esté abierta en él. Las próximas ya no se cerrarán solas a los 15 minutos sin uso.',
          boton: 'Quitar',
          variante: 'peligro',
        }
      }
      cargando={quitar.isPending}
      alCancelar={cerrar}
      alConfirmar={() => {
        if (dispositivo) quitar.mutate(dispositivo.id);
      }}
    >
      {quitar.data?.ok === false ? <AvisoErrorDispositivos error={quitar.data.error} /> : null}
    </DialogoConfirmar>
  );
}
