import { leerFecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoHabitaciones } from '@/compartido/dominio/textos-cantidad';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';
import type { PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';

import { cuantasApartadas } from '../../dominio/apartadas';
import { plazoDe } from '../../dominio/borrador-apartar';
import { textoEstadia } from '../../dominio/textos-reserva';
import { EnDuda } from '../grupos/avisos-venta';
import { type EmpresasDelHotel, SeccionResponsable } from '../grupos/seccion-responsable';
import type { GrupoExistente } from '../grupos/use-borrador-grupo';
import { SeccionFechas } from '../seccion-fechas';
import { CampoHasta } from './campo-hasta';
import { BarraApartar, FalloApartar } from './partes-apartar';
import { type EnlacesDeApartar, SeccionQueApartar } from './seccion-que-apartar';
import { type PorApartar, useApartar } from './use-apartar';

type DeLaRuta = EnlacesDeApartar &
  Pick<PropiedadesElegirHuesped, 'enlaceContacto' | 'claseEnlace' | 'alPendiente'>;

export interface PropiedadesApartar extends DeLaRuta {
  readonly sede: AccesoListo['sede'];
  readonly titulo: string;
  /** null: se crea uno nuevo. */
  readonly existente: GrupoExistente | null;
  readonly empresas: EmpresasDelHotel;
  readonly enlaceVolver: ReactNode;
  readonly enlaceGrupos: ReactNode;
  readonly enlaceGrupo: (grupoId: string) => ReactNode;
  readonly alQuedar: (grupoId: string) => void;
}

const DE_QUIEN_RESPONDE = {
  sinDatos: 'Sin datos de quien responde',
  buscar: 'Buscar a la persona',
  alConfirmar: 'Al apartar saldrá el número del grupo: dáselo para encontrarlo después.',
};

/** Guardar habitaciones para un grupo que todavía no confirma. Todas o ninguna. */
export function PaginaApartar({
  sede,
  titulo,
  existente,
  empresas,
  enlaceVolver,
  enlaceGrupos,
  enlaceGrupo,
  alQuedar,
  ...enlaces
}: PropiedadesApartar) {
  const porApartar = useApartar(sede.sedeId, existente, alQuedar);
  const { borrador, envio, hoy } = porApartar;
  const { enDuda } = borrador;
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo={titulo}
        descripcion="Nadie más las puede vender hasta la fecha que elijas. El precio será el del día en que confirmen."
      />
      {enDuda ? (
        <EnDuda
          resumen={
            <p className="font-medium">
              {textoHabitaciones(cuantasApartadas(enDuda))} · {textoEstadia(enDuda, hoy)}
            </p>
          }
          promesa="No se apartarán dos veces."
          siNoAparece={
            existente
              ? 'Si en el grupo no aparecen estas habitaciones apartadas'
              : 'Si en la lista de grupos no aparece'
          }
          {...{ envio, enlaceGrupos }}
          repetir={porApartar.repetir}
          alDescartar={porApartar.vaciar}
        />
      ) : (
        <Formulario
          {...enlaces}
          {...{ porApartar, empresas }}
          conResponsable={existente === null}
          enlaceGrupo={enlaceGrupo(borrador.grupoId)}
        />
      )}
    </>
  );
}

function Formulario({
  porApartar,
  empresas,
  conResponsable,
  enlaceGrupo,
  ...enlaces
}: DeLaRuta & {
  readonly porApartar: PorApartar;
  readonly empresas: EmpresasDelHotel;
  readonly conResponsable: boolean;
  /** Al que ya había quedado, si lo dice la API. */
  readonly enlaceGrupo: ReactNode;
}) {
  const { refPantalla, borrador, errores, hoy, cambiar } = porApartar;
  const mensajes = Object.values(errores);
  return (
    <div ref={refPantalla} className="@container space-y-6">
      <FalloApartar porApartar={porApartar} enlaceGrupo={enlaceGrupo} />
      {mensajes.length > 1 ? <ResumenErrores mensajes={mensajes} formulario={refPantalla} /> : null}
      <div
        key={borrador.bloqueoId}
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @4xl:grid-cols-2"
      >
        <Tarjeta aria-label="Fechas y habitaciones" className="space-y-8">
          <SeccionFechas
            titulo="¿Cuándo?"
            escritas={borrador}
            errores={errores}
            hoy={hoy}
            alCambiar={cambiar}
            alSalir={porApartar.revisarFechas}
          />
          <SeccionQueApartar
            porApartar={porApartar}
            enlaceHabitaciones={enlaces.enlaceHabitaciones}
            enlaceTarifas={enlaces.enlaceTarifas}
          />
        </Tarjeta>
        <HastaCuandoYQuien {...enlaces} {...{ porApartar, empresas, conResponsable }} />
      </div>
      <BarraApartar porApartar={porApartar} />
    </div>
  );
}

function HastaCuandoYQuien({
  porApartar,
  empresas,
  conResponsable,
  ...enlaces
}: DeLaRuta & {
  readonly porApartar: PorApartar;
  readonly empresas: EmpresasDelHotel;
  readonly conResponsable: boolean;
}) {
  const { borrador, errores, hoy, cambiar } = porApartar;
  return (
    <div className="space-y-6">
      <Tarjeta aria-label="Hasta cuándo">
        <SeccionFormulario titulo="¿Hasta cuándo?">
          <CampoHasta
            valor={plazoDe(borrador, hoy)}
            entrada={leerFecha(borrador.entrada)}
            hoy={hoy}
            error={errores.hasta}
            alCambiar={(hasta) => {
              cambiar({ hasta });
            }}
            alSalir={porApartar.revisarFechas}
          />
        </SeccionFormulario>
      </Tarjeta>
      {conResponsable ? (
        <SeccionResponsable
          {...enlaces}
          textos={DE_QUIEN_RESPONDE}
          quien={borrador}
          error={errores.huesped}
          empresas={empresas}
          conPrecio={false}
          alResponder={cambiar}
          alRegistrar={porApartar.setRegistrando}
        />
      ) : null}
    </div>
  );
}
