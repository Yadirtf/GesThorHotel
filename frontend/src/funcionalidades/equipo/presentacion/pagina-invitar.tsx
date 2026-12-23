import { useRef, type ReactNode } from 'react';

import { rolesAsignables } from '@/compartido/dominio/roles';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { AvisoErrorEquipo } from './aviso-error-equipo';
import { EditorRolesSede } from './editor-roles-sede';
import { EnlaceCreado } from './enlace-creado';
import { useFormularioInvitar, type InvitacionCreada } from './use-formulario-invitar';

export interface PropiedadesPaginaInvitar {
  readonly acceso: AccesoListo;
  /** «Volver a Tu equipo» (lo pone la ruta). */
  readonly enlaceEquipo: ReactNode;
  /** «← Tu equipo», arriba del título: la salida sin invitar a nadie. */
  readonly enlaceVolver: ReactNode;
}

/**
 * Invitar en dos datos: el nombre y el rol en cada sede. Sin correo: el enlace se manda por WhatsApp y la
 * persona elige su contraseña.
 */
export function PaginaInvitar({ acceso, enlaceEquipo, enlaceVolver }: PropiedadesPaginaInvitar) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const formulario = useFormularioInvitar(acceso, refFormulario);
  const { campos } = formulario;
  if (formulario.creada) {
    return (
      <Creada creada={formulario.creada} enlaceEquipo={enlaceEquipo} alOtra={formulario.otra} />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Equipo"
        titulo="Invitar a alguien"
        descripcion="No necesita correo: le llegará un enlace para crear su contraseña. Los dos datos son obligatorios."
      />
      {formulario.fallo ? <AvisoErrorEquipo error={formulario.fallo} /> : null}
      <Tarjeta aria-label="Datos de la invitación">
        <form ref={refFormulario} noValidate onSubmit={formulario.enviar} className="space-y-6">
          <Campo
            etiqueta="Nombre y apellido"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={120}
            value={campos.nombre}
            error={campos.errores.nombre}
            aria-required
            onChange={(evento) => {
              campos.setNombre(evento.target.value);
            }}
          />
          <EditorRolesSede
            sedes={formulario.sedes}
            roles={rolesAsignables(acceso.acceso.esDueno)}
            valores={campos.roles}
            alCambiar={campos.setRoles}
            error={campos.errores.roles}
          />
          <Boton type="submit" className="w-full sm:w-auto" cargando={formulario.enviando}>
            {formulario.enviando ? 'Creando invitación…' : 'Crear invitación'}
          </Boton>
        </form>
      </Tarjeta>
    </>
  );
}

function Creada({
  creada,
  enlaceEquipo,
  alOtra,
}: {
  readonly creada: InvitacionCreada;
  readonly enlaceEquipo: ReactNode;
  readonly alOtra: () => void;
}) {
  return (
    <>
      <EncabezadoPagina
        antetitulo="Equipo"
        titulo={`Listo. Ahora envíale el enlace a ${creada.nombre}`}
        descripcion="Con él crea su contraseña y entra. Mientras no lo use, la verás en Invitaciones pendientes."
      />
      <Tarjeta aria-label="Enlace de invitación">
        <EnlaceCreado nombre={creada.nombre} enlace={creada.enlace} />
      </Tarjeta>
      <div className="flex flex-col gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        {enlaceEquipo}
        <Boton variante="fantasma" onClick={alOtra}>
          Invitar a otra persona
        </Boton>
      </div>
    </>
  );
}
