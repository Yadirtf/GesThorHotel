import { type ReactNode, useEffect, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { PasoCodigosRecuperacion, useEnfocarTitulo, useSesion } from '@/funcionalidades/sesion';

import type { CambioCelular } from '../dominio/verificacion';
import { AvisoErrorVerificacion } from './aviso-error-verificacion';
import { AccionesConIdentidad, type Pedido } from './acciones-con-identidad';
import { SeccionVerificacion, SinVerificacion } from './seccion-verificacion';
import type { TextoAviso } from './textos-verificacion';
import { useEstadoVerificacion } from './use-verificacion';
import { VistaCambiarCelular } from './vista-cambiar-celular';

type Vista =
  | { readonly tipo: 'resumen'; readonly hecho: TextoAviso | null }
  | { readonly tipo: 'codigos'; readonly codigos: readonly string[] }
  | { readonly tipo: 'cambio'; readonly cambio: CambioCelular };

const RESUMEN: Vista = { tipo: 'resumen', hecho: null };
const CODIGOS_LISTOS: TextoAviso = {
  titulo: 'Tus códigos nuevos quedaron listos',
  detalle: 'Los códigos anteriores ya no sirven.',
};
const CELULAR_LISTO: TextoAviso = {
  titulo: 'Tu celular nuevo quedó conectado',
  detalle:
    'Cerramos tu sesión en los demás equipos y celulares. Desde ahora usa los códigos del celular nuevo.',
};

export interface PropiedadesPaginaCuenta {
  /**
   * Avisa si hay algo en pantalla que no se puede volver a ver (los códigos nuevos o el QR del celular nuevo),
   * para que la ruta pregunte antes de salir.
   */
  readonly alPendiente?: (pendiente: boolean) => void;
  /** Lo demás de la cuenta (Tu PIN); lo pone la ruta y se esconde mientras hay códigos o un QR a la vista. */
  readonly children?: ReactNode;
}

/**
 * Tu cuenta (#176): ver la verificación en dos pasos, generar códigos de recuperación nuevos y cambiar de
 * celular. No necesita sede: es de la persona, no del hotel.
 */
export function PaginaCuenta({ alPendiente, children }: PropiedadesPaginaCuenta) {
  const [vista, setVista] = useState<Vista>(RESUMEN);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const etapa = `${vista.tipo}${vista.tipo === 'resumen' && vista.hecho ? '-hecho' : ''}`;
  const contenedor = useEnfocarTitulo(etapa);
  useEffect(() => {
    alPendiente?.(vista.tipo !== 'resumen');
    window.scrollTo({ top: 0 });
  }, [vista.tipo, alPendiente]);
  return (
    <div ref={contenedor} className="space-y-6">
      <VistaActual vista={vista} alCambiarVista={setVista} alPedir={setPedido} />
      {vista.tipo === 'resumen' ? children : null}
      <AccionesConIdentidad
        pedido={pedido}
        alCerrar={() => {
          setPedido(null);
        }}
        alCodigos={(codigos) => {
          setVista({ tipo: 'codigos', codigos });
        }}
        alCambio={(cambio) => {
          setVista({ tipo: 'cambio', cambio });
        }}
      />
    </div>
  );
}

interface PropiedadesVistaActual {
  readonly vista: Vista;
  readonly alCambiarVista: (vista: Vista) => void;
  readonly alPedir: (pedido: Pedido) => void;
}

function VistaActual({ vista, alCambiarVista, alPedir }: PropiedadesVistaActual) {
  const { sesion } = useSesion();
  const perfil = sesion.estado === 'activa' ? sesion.perfil : null;
  if (vista.tipo === 'codigos') {
    return (
      <PasoCodigosRecuperacion
        antetitulo="Códigos nuevos"
        codigos={vista.codigos}
        cuenta={perfil?.correo ?? ''}
        textoContinuar="Volver a Tu cuenta"
        alContinuar={() => {
          alCambiarVista({ tipo: 'resumen', hecho: CODIGOS_LISTOS });
        }}
      />
    );
  }
  if (vista.tipo === 'cambio') {
    return (
      <VistaCambiarCelular
        cambio={vista.cambio}
        alCancelar={() => {
          alCambiarVista(RESUMEN);
        }}
        alReintentar={() => {
          alCambiarVista(RESUMEN);
          alPedir('cambio');
        }}
        alTerminar={() => {
          alCambiarVista({ tipo: 'resumen', hecho: CELULAR_LISTO });
        }}
      />
    );
  }
  return (
    <>
      <EncabezadoPagina
        antetitulo="Tu cuenta"
        titulo={perfil?.nombre ?? 'Tu cuenta'}
        descripcion={perfil?.correo}
      />
      {vista.hecho ? (
        <Aviso tono="exito" titulo={vista.hecho.titulo}>
          <p>{vista.hecho.detalle}</p>
        </Aviso>
      ) : null}
      <Resumen alPedir={alPedir} />
    </>
  );
}

/** El estado de la verificación, o lo que impidió cargarlo. */
function Resumen({ alPedir }: { readonly alPedir: (pedido: Pedido) => void }) {
  const consulta = useEstadoVerificacion();
  const datos = consulta.data;
  if (!datos) return <EsqueletoTexto lineas={4} />;
  if (!datos.ok && datos.error.tipo === 'sin-verificacion') return <SinVerificacion />;
  if (!datos.ok) {
    return (
      <AvisoErrorVerificacion error={datos.error} reintentar={() => void consulta.refetch()} />
    );
  }
  return (
    <SeccionVerificacion
      estado={datos.valor}
      alGenerarCodigos={() => {
        alPedir('codigos');
      }}
      alCambiarCelular={() => {
        alPedir('cambio');
      }}
    />
  );
}
