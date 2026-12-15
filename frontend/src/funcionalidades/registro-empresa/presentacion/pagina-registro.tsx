import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CasillaReto } from '@/compartido/ui/casilla-reto';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { RegistroCreado } from '../dominio/error-registro';
import { AvisoServicio } from './aviso-servicio';
import { RegistroExitoso } from './registro-exitoso';
import { ResumenErrores } from './resumen-errores';
import { SeccionCuenta, SeccionHotel } from './secciones-registro';
import { TEXTO_ESPERANDO_RETO } from './textos-registro';
import { useFormularioRegistro } from './use-formulario-registro';

export interface PropiedadesPaginaRegistro {
  /** Lo que la ruta ofrece tras registrar: el enlace para entrar con el correo ya escrito. */
  readonly despuesDeRegistrar?: (registro: RegistroCreado) => ReactNode;
}

/** Registro de un hotel nuevo: empresa, primera sede y cuenta del dueño en un solo paso. */
export function PaginaRegistro({ despuesDeRegistrar }: PropiedadesPaginaRegistro) {
  const { formulario, enlazar, errores, intentoEnviar, enviar, mutacion, reto } =
    useFormularioRegistro();
  const resultado = mutacion.data;

  if (resultado?.ok) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <RegistroExitoso registro={resultado.valor} />
        {despuesDeRegistrar?.(resultado.valor)}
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
        // Una clave por envío: cada intento fallido vuelve a llevar el foco al aviso.
        <AvisoServicio key={mutacion.submittedAt} error={errorServicio} />
      ) : null}
      {intentoEnviar && errores.length > 0 && !mutacion.isPending ? (
        <ResumenErrores errores={errores} formulario={formulario} />
      ) : null}
      <Tarjeta aria-label="Datos del registro">
        <form ref={formulario} noValidate onSubmit={enviar} className="space-y-10">
          <SeccionHotel enlazar={enlazar} />
          <SeccionCuenta enlazar={enlazar} />
          {reto.reto ? (
            <CasillaReto
              key={reto.clave}
              reto={reto.reto}
              accion="registro"
              alCambiar={reto.alCambiar}
              error={reto.esperando ? TEXTO_ESPERANDO_RETO : undefined}
            />
          ) : null}
          <Boton
            type="submit"
            className="w-full sm:w-auto"
            aria-disabled={mutacion.isPending || reto.esperando}
          >
            {textoBoton(mutacion.isPending, reto.esperando)}
          </Boton>
        </form>
      </Tarjeta>
    </div>
  );
}

function textoBoton(enviando: boolean, esperandoReto: boolean): string {
  if (enviando) return 'Registrando tu hotel…';
  return esperandoReto ? 'Verificando…' : 'Registrar mi hotel';
}
