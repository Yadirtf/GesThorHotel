import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import type { AccesoListo } from '@/funcionalidades/acceso';
import type { HuecoElegido } from '@/funcionalidades/reservas';

import type { ApartadaCalendario, EstadiaCalendario } from '../dominio/calendario';
import { conCambio, type VistaCalendario } from '../dominio/ventana';
import { NoCargo, SinHabitaciones } from './avisos-calendario';
import { Controles } from './controles';
import { DiasDelCalendario } from './dias-del-calendario';
import { useDiasPedidos } from './use-dias-pedidos';

export interface PropiedadesPaginaCalendario {
  readonly sede: AccesoListo['sede'];
  readonly vista: VistaCalendario;
  /** Con PIN solo se ven los días del turno. */
  readonly conPin: boolean;
  /** Letra y botones grandes: caben menos días. */
  readonly guiado: boolean;
  readonly alCambiar: (vista: VistaCalendario) => void;
  readonly alReservar: (hueco: HuecoElegido) => void;
  readonly alRecibir: (hueco: HuecoElegido) => void;
  /** `principal`: no hay otra cosa que hacer con ella. */
  readonly enlaceReserva: (numero: number, principal: boolean) => ReactNode;
  /** null: quien mira no atiende las cuentas. */
  readonly enlaceCuenta: ((estadia: EstadiaCalendario, principal: boolean) => ReactNode) | null;
  /** Hacer su check-in, o ver el que ya tiene. */
  readonly enlaceCheckIn: (estadia: EstadiaCalendario, principal: boolean) => ReactNode;
  /** Pasar a otra a quien ya está adentro: el enlace, y al soltarlo sobre la que se quiere (#103). */
  readonly enlaceHabitacion: (estadia: EstadiaCalendario) => ReactNode;
  readonly alPasar: (reservaId: string, habitacionId: string) => void;
  /** La que se eligió en la lista de reservas para cambiarla; `vez` cambia aunque sea la misma. */
  readonly porCambiar: { readonly numero: number; readonly vez: string } | null;
  /** Al grupo que tiene apartada una habitación. */
  readonly enlaceGrupo: (grupo: ApartadaCalendario['grupo']) => ReactNode;
  readonly enlaceNueva: ReactNode;
  readonly enlaceAgregar: ReactNode;
}

function ComoVa(enVivo: ReturnType<typeof useDiasPedidos>['enVivo']) {
  const { calendario = null, error = null, leidoEn = 0 } = enVivo.lectura ?? {};
  return calendario ? (
    <EstadoLectura
      {...enVivo}
      leidoEn={leidoEn}
      fallo={error && (error === 'sin-conexion' ? 'sin-conexion' : 'otro')}
    />
  ) : (
    'Quién está en cada habitación y qué queda libre.'
  );
}

/** Quién está en cada habitación, día por día, y qué queda libre (#85). */
export function PaginaCalendario(propiedades: PropiedadesPaginaCalendario) {
  const { sede, vista, conPin, enlaceNueva, alCambiar } = propiedades;
  const { ancha, modo, ventana, hoy, enVivo, deOtrosDias } = useDiasPedidos(propiedades);
  const { lectura } = enVivo;
  const calendario = lectura?.calendario ?? null;
  const fallo = {
    error: lectura?.error ?? null,
    cargando: enVivo.cargando,
    reintentar: () => void enVivo.refrescar(),
    irAHoy: () => {
      alCambiar(conCambio(vista, { desde: null }));
    },
  };
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Calendario"
        descripcion={<ComoVa {...enVivo} />}
        acciones={enlaceNueva}
      />
      {calendario?.habitaciones.length === 0 ? (
        <SinHabitaciones {...propiedades} />
      ) : (
        <>
          <Controles
            modo={modo}
            ventana={ventana}
            hoy={hoy}
            vista={vista}
            ancha={ancha}
            conPin={conPin}
            conPisos={(calendario?.pisos.length ?? 0) > 0 && (calendario?.tipos.length ?? 0) > 1}
            alCambiar={alCambiar}
          />
          {!lectura ? (
            <CargandoFichas
              etiqueta="Cargando el calendario"
              {...(modo === 'dia' ? {} : { cantidad: 8, alto: 'h-11' })}
            />
          ) : !calendario ? (
            <NoCargo {...fallo} />
          ) : (
            <>
              {deOtrosDias ? <NoCargo {...fallo} siguen={calendario} /> : null}
              <DiasDelCalendario
                {...propiedades}
                calendario={calendario}
                modo={modo}
                cambiandoDias={enVivo.cambiandoDias}
                alCambiarReserva={enVivo.refrescar}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
