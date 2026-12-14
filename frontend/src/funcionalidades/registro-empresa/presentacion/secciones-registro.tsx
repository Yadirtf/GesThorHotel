import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';

import { verNit } from '../dominio/vista-nit';
import { ayudaContrasena, ayudaNit } from './textos-registro';
import type { useFormularioRegistro } from './use-formulario-registro';

type Enlazar = ReturnType<typeof useFormularioRegistro>['enlazar'];

interface PropiedadesSeccion {
  readonly enlazar: Enlazar;
}

const obligatorio = { 'aria-required': true } as const;

function Grupo({
  titulo,
  children,
}: {
  readonly titulo: string;
  readonly children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-5">
      <legend className="mb-4 text-xl font-semibold text-primario">{titulo}</legend>
      {children}
    </fieldset>
  );
}

/** Empresa y primera sede: lo que aparece en el RUT y lo que ven los huéspedes. */
export function SeccionHotel({ enlazar }: PropiedadesSeccion) {
  const nit = enlazar('empresa.nit');
  return (
    <Grupo titulo="Tu hotel">
      <Campo
        etiqueta="NIT de la empresa"
        ayuda={ayudaNit(verNit(nit.value))}
        ayudaViva
        inputMode="numeric"
        autoComplete="off"
        {...obligatorio}
        {...nit}
      />
      <Campo
        etiqueta="Razón social"
        ayuda="Tal como aparece en el RUT."
        autoComplete="organization"
        {...obligatorio}
        {...enlazar('empresa.razonSocial')}
      />
      <Campo
        etiqueta="Nombre del hotel"
        ayuda="El que conocen tus huéspedes."
        {...obligatorio}
        {...enlazar('sede.nombre')}
      />
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <Campo
          etiqueta="Ciudad o municipio"
          autoComplete="address-level2"
          {...obligatorio}
          {...enlazar('sede.ciudad')}
        />
        <Campo
          etiqueta="Habitaciones"
          inputMode="numeric"
          autoComplete="off"
          {...obligatorio}
          {...enlazar('sede.habitaciones')}
        />
      </div>
    </Grupo>
  );
}

/** Cuenta de quien registra: será el dueño de la empresa en el sistema. */
export function SeccionCuenta({ enlazar }: PropiedadesSeccion) {
  const contrasena = enlazar('dueno.contrasena');
  return (
    <Grupo titulo="Tu cuenta">
      <Campo
        etiqueta="Tu nombre"
        autoComplete="name"
        {...obligatorio}
        {...enlazar('dueno.nombre')}
      />
      <Campo
        etiqueta="Correo"
        ayuda="Con este correo entrarás al sistema."
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        {...obligatorio}
        {...enlazar('dueno.correo')}
      />
      <CampoContrasena
        etiqueta="Contraseña"
        ayuda={ayudaContrasena(contrasena.value)}
        autoComplete="new-password"
        {...obligatorio}
        {...contrasena}
      />
    </Grupo>
  );
}
