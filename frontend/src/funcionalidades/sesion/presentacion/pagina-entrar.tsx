import type { ComponentProps, ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import type { Perfil } from '../dominio/sesion';
import { FormularioEntrar } from './formulario-entrar';
import { PasoCodigo } from './paso-codigo';
import { PasoCodigosRecuperacion } from './paso-codigos-recuperacion';
import { PasoInscribir } from './paso-inscribir';
import { PasoRecuperacionUsada } from './paso-recuperacion-usada';
import { useEnfocarTitulo } from './use-enfocar-titulo';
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
 * Entrar con correo o usuario y contraseña; dueños y administradores, además con el código de su celular
 * (#62). Una sola columna estrecha, pensada para el celular de recepción.
 */
export function PaginaEntrar({
  identificadorInicial = '',
  alEntrar,
  pie,
}: PropiedadesPaginaEntrar) {
  const { etapa, volver, reintentar, pedirCodigo, verificado, activado, abrir } =
    useEtapasEntrar(alEntrar);
  const contenedor = useEnfocarTitulo(etapa.tipo);
  return (
    <div ref={contenedor} className="mx-auto max-w-md space-y-6 lg:pt-10">
      {etapa.tipo === 'contrasena' ? (
        <EtapaContrasena
          key={etapa.cuenta}
          identificadorInicial={etapa.cuenta || identificadorInicial}
          alEntrar={alEntrar}
          alPedirCodigo={pedirCodigo}
          pie={pie}
        />
      ) : etapa.tipo === 'codigo' ? (
        <PasoCodigo
          desafio={etapa.desafio}
          alVerificar={verificado}
          alVolver={volver}
          alReintentar={reintentar}
        />
      ) : etapa.tipo === 'inscribir' ? (
        <PasoInscribir
          desafio={etapa.desafio}
          secreto={etapa.secreto}
          uri={etapa.uri}
          alActivar={(sesion, codigos) => {
            activado(sesion, codigos, etapa.cuenta);
          }}
          alVolver={volver}
          alReintentar={reintentar}
        />
      ) : etapa.tipo === 'codigos' ? (
        <PasoCodigosRecuperacion
          codigos={etapa.codigos}
          cuenta={etapa.cuenta}
          alContinuar={() => {
            abrir(etapa.sesion);
          }}
        />
      ) : (
        <PasoRecuperacionUsada
          restantes={etapa.restantes}
          alContinuar={() => {
            abrir(etapa.sesion);
          }}
        />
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
