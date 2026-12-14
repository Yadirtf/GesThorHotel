import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { RegistroExitoso } from './registro-exitoso';
import { ResumenErrores } from './resumen-errores';
import { SeccionCuenta, SeccionHotel } from './secciones-registro';
import { avisoServicio } from './textos-registro';
import { useFormularioRegistro } from './use-formulario-registro';

export interface PropiedadesPaginaRegistro {
  /** Lo que la ruta ofrece tras registrar (por ejemplo, el enlace para entrar). */
  readonly despuesDeRegistrar?: ReactNode;
}

/** Registro de un hotel nuevo: empresa, primera sede y cuenta del dueño en un solo paso. */
export function PaginaRegistro({ despuesDeRegistrar }: PropiedadesPaginaRegistro) {
  const { formulario, enlazar, errores, intentoEnviar, enviar, mutacion } = useFormularioRegistro();
  const resultado = mutacion.data;

  if (resultado?.ok) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <RegistroExitoso registro={resultado.valor} />
        {despuesDeRegistrar}
      </div>
    );
  }

  const errorServicio = resultado && resultado.error.tipo !== 'campos' ? resultado.error : null;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold text-primario">Registra tu hotel</h1>
        <p className="text-texto-suave">
          Toma unos dos minutos. Ten a mano el NIT y la razón social de tu RUT. Todos los datos son
          obligatorios.
        </p>
      </header>
      {errorServicio ? (
        <Aviso tono="peligro" titulo={avisoServicio[errorServicio.tipo].titulo}>
          <p>{avisoServicio[errorServicio.tipo].detalle}</p>
        </Aviso>
      ) : null}
      {intentoEnviar && errores.length > 0 && !mutacion.isPending ? (
        <ResumenErrores errores={errores} formulario={formulario} />
      ) : null}
      <Tarjeta aria-label="Datos del registro">
        <form ref={formulario} noValidate onSubmit={enviar} className="space-y-10">
          <SeccionHotel enlazar={enlazar} />
          <SeccionCuenta enlazar={enlazar} />
          <Boton type="submit" className="w-full sm:w-auto" aria-disabled={mutacion.isPending}>
            {mutacion.isPending ? 'Registrando tu hotel…' : 'Registrar mi hotel'}
          </Boton>
        </form>
      </Tarjeta>
    </div>
  );
}
