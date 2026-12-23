import { faltaParaPublicar, type Oferta, type PlanOferta } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { compararOfertas, ejemploAlMes } from '../dominio/cambios';
import type { EstadoOferta } from '../dominio/oferta-editable';
import { AccionesPublicar } from './acciones-publicar';
import { ConOferta } from './con-oferta';
import { LlamadasDeAtencion } from './llamadas-de-atencion';
import { contarCambio } from './textos-consola';

export interface PropiedadesPaginaRevisar {
  readonly enlaceVolver: ReactNode;
  readonly enlaceEditar: (plan: PlanOferta) => ReactNode;
  readonly enlaceSueltos: ReactNode;
  readonly alTerminar: (hecho: string) => void;
}

/** Lo último antes de que cualquiera vea los precios (#219): qué cambia, qué llama la atención y cuánto se pagaría. */
export function PaginaRevisar(propiedades: PropiedadesPaginaRevisar) {
  return (
    <>
      {propiedades.enlaceVolver}
      <EncabezadoPagina
        antetitulo="Planes y precios"
        titulo="Revisar y publicar"
        descripcion="Mira cada precio antes de que lo vean los hoteles."
      />
      <ConOferta>
        {(estado, recargar) => <Revision {...propiedades} estado={estado} recargar={recargar} />}
      </ConOferta>
    </>
  );
}

const FALTAS = {
  'sin-planes': 'Crea al menos un plan.',
  'ninguno-disponible':
    'Todos los planes traen módulos en camino. Deja al menos uno que ya se pueda usar.',
  'recomendado-en-camino': 'El plan recomendado trae módulos en camino. Recomienda otro.',
} as const;

function Revision({
  estado,
  recargar,
  alTerminar,
  enlaceEditar,
  enlaceSueltos,
}: PropiedadesPaginaRevisar & {
  readonly estado: EstadoOferta;
  readonly recargar: () => Promise<unknown>;
}) {
  const { borrador, publicada } = estado;
  const cambios = compararOfertas(publicada?.oferta ?? null, borrador);
  if (cambios.length === 0) {
    return (
      <EstadoVacio
        icono="exito"
        titulo="No hay cambios por publicar"
        descripcion="Los hoteles ya ven lo mismo que tienes en el borrador."
      />
    );
  }
  return (
    <>
      <Falta borrador={borrador} enlaceEditar={enlaceEditar} />
      <LlamadasDeAtencion cambios={cambios} borrador={borrador} />
      <Seccion titulo="Qué cambia">
        <ListaFichas etiqueta="Cambios">
          {cambios.map((cambio) => {
            const { clave, insignia, titulo, detalles } = contarCambio(cambio);
            return (
              <Ficha
                key={clave}
                titulo={titulo}
                insignias={<InsigniaEstado tono="neutro">{insignia}</InsigniaEstado>}
                detalles={detalles}
                accion={
                  cambio.tipo === 'suelto'
                    ? enlaceSueltos
                    : cambio.tipo === 'nuevo' || cambio.tipo === 'cambia'
                      ? enlaceEditar(cambio.plan)
                      : null
                }
              />
            );
          })}
        </ListaFichas>
      </Seccion>
      <Ejemplos borrador={borrador} />
      <AccionesPublicar
        estado={estado}
        recargar={recargar}
        puedePublicar={faltaParaPublicar(borrador) === null}
        alTerminar={alTerminar}
      />
    </>
  );
}

/** Qué impide publicar todavía, con el camino para arreglarlo. */
function Falta({
  borrador,
  enlaceEditar,
}: Pick<PropiedadesPaginaRevisar, 'enlaceEditar'> & { readonly borrador: Oferta }) {
  const falta = faltaParaPublicar(borrador);
  return falta ? (
    <Aviso tono="advertencia" titulo="Todavía no se puede publicar">
      <p>{FALTAS[falta]}</p>
      {falta === 'recomendado-en-camino'
        ? borrador.planes.filter((p) => p.recomendado).map(enlaceEditar)
        : null}
    </Aviso>
  ) : null;
}

function Seccion({ titulo, children }: { readonly titulo: string; readonly children: ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-3">
      <h2 className="font-titulo text-subtitulo font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

const TAMANOS = [10, 20, 50];

function Ejemplos({ borrador }: { readonly borrador: Oferta }) {
  return (
    <Seccion titulo="Cuánto pagaría un hotel al mes, con IVA">
      <p className="text-texto-suave">En el orden en que los hoteles verán los planes.</p>
      <ListaFichas etiqueta="Ejemplos por plan">
        {borrador.planes.map(({ planId, nombre }) => (
          <Ficha
            key={planId}
            titulo={nombre}
            detalles={TAMANOS.map((n) => (
              <span key={n} className="flex max-w-xs justify-between gap-6 tabular-nums">
                <span>{n} habitaciones</span>
                <span>{textoDinero(ejemploAlMes(borrador, planId, n))}</span>
              </span>
            ))}
          />
        ))}
      </ListaFichas>
    </Seccion>
  );
}
