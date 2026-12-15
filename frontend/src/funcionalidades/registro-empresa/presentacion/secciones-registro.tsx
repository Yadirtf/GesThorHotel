import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import { verNit } from '../dominio/vista-nit';
import { SelectorLugar } from './selector-lugar';
import { ayudaContrasena, ayudaNit } from './textos-registro';
import type { useFormularioRegistro } from './use-formulario-registro';

type Enlazar = ReturnType<typeof useFormularioRegistro>['enlazar'];

interface PropiedadesSeccion {
  readonly enlazar: Enlazar;
}

const obligatorio = { 'aria-required': true } as const;

/** Empresa y primera sede: lo que aparece en el RUT y lo que ven los huéspedes. */
export function SeccionHotel({ enlazar }: PropiedadesSeccion) {
  const nit = enlazar('empresa.nit');
  return (
    <SeccionFormulario
      numero={1}
      titulo="Tu hotel"
      descripcion="Los datos de tu RUT y cómo te conocen tus huéspedes."
    >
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
      <SelectorLugar enlazar={enlazar} />
      <Campo
        etiqueta="Habitaciones"
        inputMode="numeric"
        autoComplete="off"
        className="sm:max-w-48"
        {...obligatorio}
        {...enlazar('sede.habitaciones')}
      />
    </SeccionFormulario>
  );
}

/** Cuenta de quien registra: será el dueño de la empresa en el sistema. */
export function SeccionCuenta({ enlazar }: PropiedadesSeccion) {
  const contrasena = enlazar('dueno.contrasena');
  return (
    <SeccionFormulario
      numero={2}
      titulo="Tu cuenta"
      descripcion="Quien registra queda como dueño del hotel en el sistema."
    >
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
    </SeccionFormulario>
  );
}
