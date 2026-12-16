import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { leerToken, type VistaInvitacion } from '../dominio/invitacion';
import { useCasosInvitacion } from './contexto-invitacion';
import { FormularioCuentaExistente } from './formulario-cuenta-existente';
import { FormularioCuentaNueva } from './formulario-cuenta-nueva';
import { avisoInvitacion, primerNombre, textoRol } from './textos-invitacion';

export interface PropiedadesPaginaInvitacion {
  /** El fragmento de la dirección (#token), leído una vez por la ruta. */
  readonly fragmento: string;
  readonly alEntrar: () => void;
  /** Que entre a mano, con el correo o usuario ya escrito. */
  readonly alIrAEntrar: (identificador: string) => void;
}

/**
 * Lo que ve quien recibe el enlace por WhatsApp: quién lo invita, con qué rol, su usuario y un solo paso
 * para entrar. La consulta no se repite sola: el enlace es de un solo uso y no hay nada que refrescar.
 */
export function PaginaInvitacion({
  fragmento,
  alEntrar,
  alIrAEntrar,
}: PropiedadesPaginaInvitacion) {
  const casos = useCasosInvitacion();
  const [token] = useState(() => leerToken(fragmento));
  const consulta = useQuery({
    // El token no va en la clave ni se guarda al salir de la página: es la credencial de la invitación.
    queryKey: ['invitacion'],
    queryFn: () => casos.consultar(token ?? ''),
    enabled: token !== null,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (token === null) return <EnlaceRoto tipo="incompleto" />;
  const datos = consulta.data;
  if (!datos) return <EsqueletoTexto lineas={6} />;
  if (!datos.ok) {
    if (datos.error.tipo === 'invalida') return <EnlaceRoto tipo="vencido" />;
    const { titulo, detalle } = avisoInvitacion(datos.error);
    return (
      <EstadoVacio
        nivel={1}
        icono="alerta"
        titulo={titulo}
        descripcion={detalle}
        accion={<Boton onClick={() => void consulta.refetch()}>Reintentar</Boton>}
      />
    );
  }
  return (
    <Bienvenida token={token} vista={datos.valor} alEntrar={alEntrar} alIrAEntrar={alIrAEntrar} />
  );
}

function EnlaceRoto({ tipo }: { readonly tipo: 'incompleto' | 'vencido' }) {
  return (
    <EstadoVacio
      nivel={1}
      icono="llave"
      titulo={tipo === 'vencido' ? 'Este enlace ya no sirve' : 'Este enlace está incompleto'}
      descripcion={
        tipo === 'vencido'
          ? 'Venció, ya se usó o lo anularon. Pide a quien te invitó que genere uno nuevo desde Tu equipo.'
          : 'Ábrelo de nuevo desde el mensaje, sin cortarlo. Si sigue igual, pide uno nuevo a quien te invitó.'
      }
    />
  );
}

function Bienvenida({
  token,
  vista,
  alEntrar,
  alIrAEntrar,
}: {
  readonly token: string;
  readonly vista: VistaInvitacion;
} & Pick<PropiedadesPaginaInvitacion, 'alEntrar' | 'alIrAEntrar'>) {
  const [conCuenta, setConCuenta] = useState(false);
  return (
    <div className="space-y-6">
      <EncabezadoPagina
        tamano="grande"
        antetitulo="Invitación"
        titulo={`${primerNombre(vista.nombre)}, te esperan en ${vista.empresa}`}
        descripcion={vista.roles.map(textoRol).join(' · ')}
      />
      {/* Quien se une con su cuenta entra con la de siempre: este usuario no es suyo. */}
      {conCuenta ? null : (
        <Tarjeta aria-label="Tu usuario" className="space-y-1">
          <p className="text-texto-suave">Tu usuario para entrar cada día</p>
          <p className="text-subtitulo font-semibold tracking-wide break-all">{vista.usuario}</p>
        </Tarjeta>
      )}
      <Tarjeta aria-label={conCuenta ? 'Unirte con tu cuenta' : 'Crear tu cuenta'}>
        {conCuenta ? (
          <FormularioCuentaExistente
            token={token}
            empresa={vista.empresa}
            alEntrar={alEntrar}
            alIrAEntrar={alIrAEntrar}
          />
        ) : (
          <FormularioCuentaNueva
            token={token}
            vista={vista}
            alEntrar={alEntrar}
            alIrAEntrar={alIrAEntrar}
          />
        )}
      </Tarjeta>
      <p className="text-center text-texto-suave">
        {conCuenta
          ? '¿Es tu primera vez en GesThorHotel?'
          : '¿Ya trabajas con GesThorHotel en otro hotel?'}{' '}
        <Boton
          variante="fantasma"
          className="text-primario underline underline-offset-4"
          onClick={() => {
            setConCuenta((antes) => !antes);
          }}
        >
          {conCuenta ? 'Crear mi cuenta' : 'Únete con tu cuenta'}
        </Boton>
      </p>
    </div>
  );
}
