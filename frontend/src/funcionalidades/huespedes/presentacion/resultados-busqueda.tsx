import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type Encontrado, type Encontrados, nombreCompleto } from '../dominio/huespedes';
import { textoDocumento } from './textos-huespedes';

/** Lo justo para reconocer a la persona: el documento y el celular, solo el final. */
const detallesDe = ({ documento, telefonoTerminaEn }: Encontrado): readonly string[] => [
  documento ? textoDocumento(documento) : 'Sin documento',
  ...(telefonoTerminaEn ? [`Celular terminado en ${telefonoTerminaEn}`] : []),
];

export function ResultadosBusqueda({
  encontrados: { huespedes, hayMas },
  enlaceNuevo,
  enlaceFicha,
}: {
  readonly encontrados: Encontrados;
  readonly enlaceNuevo: (texto: string, principal: boolean) => ReactNode;
  /** null: con esa ficha no hay nada que hacer aquí. */
  readonly enlaceFicha: (
    huespedId: string,
    nombre: string,
    estado: Encontrado['estado'],
  ) => ReactNode;
}) {
  if (huespedes.length === 0) {
    return (
      <ZonaEnfocada>
        <EstadoVacio
          icono="usuario"
          titulo="No está registrado"
          descripcion="Revisa el número. Si es su primera vez, regístralo."
          accion={enlaceNuevo('Registrar huésped', true)}
        />
      </ZonaEnfocada>
    );
  }
  return (
    <ZonaEnfocada className="space-y-4">
      <h2 className="font-titulo text-subtitulo font-semibold">
        {huespedes.length === 1
          ? 'Encontramos 1 huésped'
          : `Encontramos ${hayMas ? 'más de ' : ''}${String(huespedes.length)} huéspedes`}
      </h2>
      {hayMas ? (
        <p className="text-texto-suave">
          Muchas fichas tienen ese celular. Busca por el documento para llegar a la que es.
        </p>
      ) : null}
      <ListaFichas etiqueta="Huéspedes encontrados">
        {huespedes.map((h) => (
          <Ficha
            key={h.huespedId}
            titulo={nombreCompleto(h)}
            atenuada={h.estado === 'revocada'}
            insignias={
              h.estado === 'revocada' ? (
                <InsigniaEstado tono="advertencia">Retiró su autorización</InsigniaEstado>
              ) : null
            }
            detalles={detallesDe(h)}
            accion={enlaceFicha(h.huespedId, nombreCompleto(h), h.estado)}
          />
        ))}
      </ListaFichas>
      {enlaceNuevo('No es ninguno: registrar otro', false)}
    </ZonaEnfocada>
  );
}
