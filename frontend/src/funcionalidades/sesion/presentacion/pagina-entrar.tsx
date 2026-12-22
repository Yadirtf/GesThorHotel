import type { ComponentProps, ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import type { Perfil } from '../dominio/sesion';
import { EtapasCodigo } from './etapas-codigo';
import { FormularioEntrar } from './formulario-entrar';
import { useEnfocarTitulo } from './use-enfocar-titulo';
import { CREAR_PIN, PasoPersonas } from './paso-personas';
import { PasoPin } from './paso-pin';
import { useCompartido } from './use-compartido';
import { useEtapasEntrar } from './use-etapas-entrar';

export interface PropiedadesPaginaEntrar {
  /** Correo ya escrito, por ejemplo al llegar desde el registro. */
  readonly identificadorInicial?: string;
  /** Qué hacer al entrar (la ruta lleva al inicio). */
  readonly alEntrar: (perfil: Perfil) => void;
  /** Lo que se ofrece debajo del formulario, como el enlace para registrar un hotel. */
  readonly pie?: ReactNode;
}

/**
 * En un dispositivo compartido, primero «¿Quién eres?» y el PIN (#66). Si no, correo o usuario y contraseña;
 * dueños y administradores, además con el código de su celular (#62). Una sola columna estrecha, pensada para el celular de recepción.
 */
export function PaginaEntrar({
  identificadorInicial = '',
  alEntrar,
  pie,
}: PropiedadesPaginaEntrar) {
  const { compartido, cargando, fallo, reintentar, reintentando } = useCompartido();
  // Quien llega con su correo ya escrito (del registro o de una invitación) aún no tiene PIN.
  const etapas = useEtapasEntrar(alEntrar, identificadorInicial === '');
  const { volver, pedirCodigo } = etapas;
  const hayPersonas = cargando || fallo || reintentando || (compartido?.personas.length ?? 0) > 0;
  const etapa =
    etapas.etapa.tipo === 'personas' && !hayPersonas
      ? ({ tipo: 'contrasena', cuenta: '' } as const)
      : etapas.etapa;
  const contenedor = useEnfocarTitulo(etapa.tipo);
  return (
    <div ref={contenedor} className="mx-auto max-w-md space-y-6 lg:pt-10">
      {etapa.tipo === 'personas' ? (
        <PasoPersonas
          compartido={compartido}
          fallo={fallo}
          alReintentar={reintentar}
          alElegir={etapas.pedirPin}
          alUsarContrasena={volver}
        />
      ) : etapa.tipo === 'pin' ? (
        <PasoPin
          key={etapa.persona.miembroId}
          persona={etapa.persona}
          alEntrar={alEntrar}
          alCambiarPersona={etapas.elegirPersona}
          alUsarContrasena={volver}
        />
      ) : etapa.tipo === 'contrasena' ? (
        <EtapaContrasena
          key={etapa.cuenta}
          identificadorInicial={etapa.cuenta || identificadorInicial}
          alEntrar={alEntrar}
          alPedirCodigo={pedirCodigo}
          pie={
            hayPersonas ? (
              <Boton variante="fantasma" className="w-full" onClick={etapas.elegirPersona}>
                Entrar con PIN
              </Boton>
            ) : compartido ? (
              <p className="text-center text-texto-suave">
                Aquí también se entra con PIN. {CREAR_PIN}
              </p>
            ) : (
              pie
            )
          }
        />
      ) : (
        <EtapasCodigo etapa={etapa} etapas={etapas} />
      )}
    </div>
  );
}

/** La primera etapa: correo o usuario y contraseña. */
function EtapaContrasena({
  identificadorInicial,
  alEntrar,
  alPedirCodigo,
  pie,
}: Required<Pick<PropiedadesPaginaEntrar, 'identificadorInicial' | 'alEntrar'>> &
  Pick<PropiedadesPaginaEntrar, 'pie'> &
  Pick<ComponentProps<typeof FormularioEntrar>, 'alPedirCodigo'>) {
  return (
    <>
      <EncabezadoPagina
        antetitulo="Bienvenido de nuevo"
        titulo="Entra a tu hotel"
        descripcion="Usa tu correo o tu usuario, y tu contraseña."
      />
      <FormularioEntrar
        identificadorInicial={identificadorInicial}
        alEntrar={alEntrar}
        alPedirCodigo={alPedirCodigo}
      />
      {pie}
    </>
  );
}
