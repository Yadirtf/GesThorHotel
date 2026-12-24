import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';
import type { PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';
import { FrasesDeLaSede } from '@/funcionalidades/politicas';

import { textoEstadia } from '../../dominio/textos-reserva';
import { AvisoCambioPrecio } from '../aviso-cambio-precio';
import { SeccionFechas } from '../seccion-fechas';
import { useLlevarAApartar } from '../apartadas/use-apartar';
import { SeccionHuesped } from '../seccion-huesped';
import { SeccionPlan } from '../seccion-plan';
import { noReembolsable } from '../textos-precio';
import { AvisoFallo, EnDuda } from './avisos-venta';
import { BarraGrupo } from './barra-grupo';
import { type EnlacesDeVenta, SeccionHabitaciones } from './seccion-habitaciones';
import { textoHabitaciones } from './textos-grupo';
import type { GrupoExistente } from './use-borrador-grupo';
import { useVenderGrupo, type VentaDeGrupo } from './use-vender-grupo';

type DeLaRuta = EnlacesDeVenta &
  Pick<PropiedadesElegirHuesped, 'enlaceContacto' | 'claseEnlace' | 'alPendiente'>;

export interface PropiedadesVenderGrupo extends DeLaRuta {
  readonly sede: AccesoListo['sede'];
  readonly titulo: string;
  /** null: se crea uno nuevo. */
  readonly existente: GrupoExistente | null;
  readonly enlaceVolver: ReactNode;
  readonly enlaceGrupos: ReactNode;
  readonly enlaceGrupo: (grupoId: string) => ReactNode;
  /** A guardarlas sin venderlas, si todavía no confirman. Se lleva lo elegido. */
  readonly enlaceApartar: (alTocar: () => void) => ReactNode;
  readonly alQuedar: (grupoId: string) => void;
}

const DE_QUIEN_RESPONDE = {
  sinDatos: 'Sin datos de quien responde',
  buscar: 'Buscar a la persona',
  alConfirmar: 'Al reservar saldrán los números: dale el primero, con él encontrarán el grupo.',
};

/** Reservar varias habitaciones de una vez, o agregarle más a un grupo. Todas o ninguna. */
export function PaginaVenderGrupo({
  sede,
  titulo,
  existente,
  enlaceVolver,
  enlaceGrupos,
  enlaceGrupo,
  enlaceApartar,
  alQuedar,
  ...enlaces
}: PropiedadesVenderGrupo) {
  const grupo = useVenderGrupo(sede.sedeId, existente, alQuedar);
  const { borrador, venta, envio } = grupo;
  const llevarAApartar = useLlevarAApartar(sede.sedeId, existente);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo={titulo}
        descripcion="Todas con las mismas fechas. Se reservan todas o ninguna. ¿Aún no confirman? Apártalas."
        acciones={
          borrador.enDuda
            ? null
            : enlaceApartar(() => {
                llevarAApartar(borrador);
              })
        }
      />
      {borrador.enDuda ? (
        <EnDuda
          resumen={
            <>
              <p className="font-medium">
                {textoHabitaciones(borrador.enDuda.habitaciones.length)} ·{' '}
                {textoEstadia(borrador.enDuda, venta.hoy)}
              </p>
              <p>Total: {textoDinero(borrador.enDuda.totalVisto)}</p>
            </>
          }
          promesa="No se reservará dos veces."
          siNoAparece={
            existente
              ? 'Si en el grupo no aparecen estas habitaciones'
              : 'Si en la lista de grupos no aparece'
          }
          {...{ envio, enlaceGrupos }}
          repetir={grupo.repetir}
          alDescartar={grupo.vaciar}
        />
      ) : (
        <Formulario
          {...enlaces}
          {...{ sede, existente, grupo }}
          enlaceGrupo={enlaceGrupo(existente?.grupoId ?? borrador.grupoId)}
        />
      )}
    </>
  );
}

function Formulario({
  sede,
  existente,
  grupo,
  enlaceGrupo,
  ...enlaces
}: Pick<PropiedadesVenderGrupo, 'sede' | 'existente'> &
  DeLaRuta & {
    readonly grupo: VentaDeGrupo;
    /** Al que ya había quedado, si lo dice la API. */
    readonly enlaceGrupo: ReactNode;
  }) {
  const { refPantalla, borrador, errores, venta } = grupo;
  const mensajes = Object.values(errores);
  return (
    <div ref={refPantalla} className="@container space-y-6">
      <AvisoFallo grupo={grupo} enlaceGrupo={enlaceGrupo} />
      {mensajes.length > 1 ? <ResumenErrores mensajes={mensajes} formulario={refPantalla} /> : null}
      <div
        key={borrador.grupoId}
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @4xl:grid-cols-2"
      >
        <QueSeReserva {...enlaces} grupo={grupo} />
        <div className="space-y-6">
          {existente ? null : (
            <SeccionHuesped
              {...enlaces}
              titulo="¿Quién responde por el grupo?"
              ayuda="Con su nombre se encuentra el grupo. No tiene que hospedarse."
              textos={DE_QUIEN_RESPONDE}
              elegido={borrador}
              error={errores.huesped}
              alElegir={grupo.cambiar}
              alRegistrar={grupo.setRegistrando}
            />
          )}
          <FrasesDeLaSede sedeId={sede.sedeId} noReembolsable={noReembolsable(borrador, venta)} />
        </div>
      </div>
      {venta.precio.cambio ? (
        <AvisoCambioPrecio cambio={venta.precio.cambio} alDecirlo={venta.precio.yaSeDijo} />
      ) : null}
      <BarraGrupo grupo={grupo} agregando={existente !== null} />
    </div>
  );
}

function QueSeReserva({ grupo, ...enlaces }: EnlacesDeVenta & { readonly grupo: VentaDeGrupo }) {
  const { borrador, errores, venta, cambiar } = grupo;
  return (
    <Tarjeta aria-label="Fechas y habitaciones" className="space-y-8">
      <SeccionFechas
        titulo="¿Cuándo?"
        escritas={borrador}
        errores={errores}
        hoy={venta.hoy}
        alCambiar={cambiar}
        alSalir={grupo.revisarFechas}
      />
      <SeccionHabitaciones
        grupo={grupo}
        enlaceHabitaciones={enlaces.enlaceHabitaciones}
        enlaceTarifas={enlaces.enlaceTarifas}
        enlaceUnaSola={enlaces.enlaceUnaSola}
      />
      <SeccionPlan
        cotizacion={venta.base}
        habitacion={venta.perdidas.length > 0 ? null : venta.suma}
        plan={borrador.plan}
        ayuda="Uno para todas. Elige las habitaciones para ver cuánto valen con cada plan."
        error={errores.plan}
        alCambiar={cambiar}
      />
    </Tarjeta>
  );
}
