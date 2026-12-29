import { type ReactNode, useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { PermisoParaEmpresa } from '@/funcionalidades/huespedes';

import { conEmpresa } from '../../dominio/borrador';
import type { Reserva } from '../../dominio/reserva';
import { AvisoCambioPrecio } from '../aviso-cambio-precio';
import { type EnlacesDeHuesped, SIN_SUS_DATOS } from '../llegada/por-llegar';
import type { MarcarLimpia } from '../llegada/seccion-habitacion';
import { SeccionHuesped } from '../seccion-huesped';
import { BarraRecibir } from './barra-recibir';
import { EnDuda } from './en-duda';
import { PlanYEmpresa } from './plan-y-empresa';
import { type EnlacesDeInventario, SeccionCual } from './seccion-cual';
import { SeccionEstancia } from './seccion-estancia';
import { textoNoQuedo } from './textos-recibir';
import { type Recibir, useRecibir } from './use-recibir';

export interface PropiedadesPaginaRecibir extends EnlacesDeHuesped, EnlacesDeInventario {
  readonly sede: AccesoListo['sede'];
  readonly enlaceVolver: ReactNode;
  /** null si quien mira no marca habitaciones. */
  readonly marcarLimpia: MarcarLimpia | null;
  /** null con PIN, o sin el permiso de verlas. */
  readonly empresa: { readonly enlaceNueva: ReactNode } | null;
  readonly alRecibir: (reserva: Reserva) => void;
}

/** Entregarle una habitación a quien llegó sin reservar (#103). */
export function PaginaRecibir({
  sede,
  enlaceVolver,
  alRecibir,
  alPendiente,
  ...enlaces
}: PropiedadesPaginaRecibir) {
  const recibir = useRecibir(sede.sedeId, alRecibir);
  const { envio, registrando } = recibir;
  // Un check-in sin confirmar sigue aquí al volver; de cerrar la sesión con él avisa la raíz.
  useEffect(() => {
    alPendiente(registrando);
  }, [alPendiente, registrando]);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Recibir sin reserva"
        descripcion="Elige la habitación y entrégala de una vez."
      />
      {envio.duda && envio.enviando !== 'primera' ? (
        <EnDuda recibir={recibir} duda={envio.duda} enlaceLlegadas={enlaces.enlaceLlegadas} />
      ) : (
        <Formulario {...enlaces} recibir={recibir} />
      )}
    </>
  );
}

function Formulario({
  recibir,
  marcarLimpia,
  empresa,
  enlaceHabitaciones,
  enlaceTarifas,
  enlaceLlegadas,
  enlaceSalidas,
  ...enlaces
}: Omit<PropiedadesPaginaRecibir, 'sede' | 'enlaceVolver' | 'alRecibir' | 'alPendiente'> & {
  readonly recibir: Recibir;
}) {
  const { refPantalla, errores, recibido, cambioPrecio } = recibir;
  const mensajes = Object.values(errores);
  return (
    <div ref={refPantalla} className="@container space-y-6">
      <Novedades recibir={recibir} />
      {mensajes.length > 1 ? <ResumenErrores mensajes={mensajes} formulario={refPantalla} /> : null}
      <div
        // Al empezar de nuevo, el buscador también.
        key={recibido.llegadaId}
        // Lo que se cambie mientras se manda ya no entraría en el pedido.
        inert={recibir.envio.enviando !== null}
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @4xl:grid-cols-2"
      >
        <Tarjeta aria-label="Estancia y habitación" className="space-y-6">
          <SeccionEstancia recibir={recibir} />
          <SeccionCual
            {...{ recibir, marcarLimpia, enlaceHabitaciones, enlaceTarifas, enlaceLlegadas }}
            enlaceSalidas={enlaceSalidas}
          />
          <PlanYEmpresa {...{ recibir, empresa }} />
        </Tarjeta>
        <Quien {...enlaces} recibir={recibir} />
      </div>
      {cambioPrecio ? (
        <AvisoCambioPrecio
          cambio={cambioPrecio}
          antesDe="entregar la llave"
          alDecirlo={recibir.yaSeDijo}
        />
      ) : null}
      <BarraRecibir recibir={recibir} />
    </div>
  );
}

/** Por qué no quedó, que ya es otra noche, o que esto venía de antes. */
function Novedades({
  recibir: { envio, amanecio, retomado, cambioPrecio, vaciar },
}: {
  readonly recibir: Recibir;
}) {
  const { rechazo } = envio;
  // El precio nuevo ya se dice con los dos totales.
  if (rechazo && !(rechazo.error === 'precio-cambio' && cambioPrecio)) {
    const { titulo, detalle } = textoNoQuedo(rechazo.error, rechazo.numero);
    return (
      <ZonaEnfocada key={rechazo.error}>
        <Aviso tono="advertencia" titulo={titulo}>
          {detalle}
        </Aviso>
      </ZonaEnfocada>
    );
  }
  if (amanecio) {
    return (
      <Aviso tono="info" titulo="Ya amaneció: la noche se cuenta desde hoy">
        Revisa el total antes de seguir.
      </Aviso>
    );
  }
  return retomado ? (
    <Aviso tono="info" titulo="Seguimos donde ibas">
      <p>Revisa que sea la misma persona.</p>
      <Boton variante="secundario" className="mt-3" onClick={vaciar}>
        Empezar de nuevo
      </Boton>
    </Aviso>
  ) : null;
}

const SIN_AVISAR = () => undefined;

function Quien({
  recibir,
  ...enlaces
}: Omit<EnlacesDeHuesped, 'alPendiente'> & { readonly recibir: Recibir }) {
  const { recibido, errores, cambiar } = recibir;
  const { compania, huesped } = recibido;
  return (
    <div className="space-y-6">
      <SeccionHuesped
        {...enlaces}
        titulo="¿Quién se aloja?"
        textos={SIN_SUS_DATOS}
        elegido={recibido}
        error={errores.huesped}
        alElegir={cambiar}
        alRegistrar={recibir.setRegistrando}
        alPendiente={SIN_AVISAR}
      />
      {compania && huesped ? (
        <PermisoParaEmpresa
          key={huesped.huespedId}
          huespedId={huesped.huespedId}
          {...enlaces}
          error={errores.permiso}
          alFaltar={recibir.setFaltaPermiso}
          alSeguirSinEmpresa={() => {
            cambiar(conEmpresa(recibido, null));
          }}
        />
      ) : null}
    </div>
  );
}
