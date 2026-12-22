import type { ReactNode } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { CasillaReto } from '@/compartido/ui/casilla-reto';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ProgresoFormulario } from '@/compartido/ui/progreso-formulario';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { RegistroCreado } from '../dominio/error-registro';
import { CAMPOS_REGISTRO } from '../dominio/formulario-registro';
import { AvisoServicio } from './aviso-servicio';
import { RegistroExitoso } from './registro-exitoso';
import { SeccionCuenta, SeccionHotel } from './secciones-registro';
import { TEXTO_ESPERANDO_RETO } from './textos-registro';
import { useFormularioRegistro } from './use-formulario-registro';

export interface PropiedadesPaginaRegistro {
  /** Lo que la ruta ofrece tras registrar: el enlace para entrar con el correo ya escrito. */
  readonly despuesDeRegistrar?: (registro: RegistroCreado) => ReactNode;
}

/** Registro de un hotel nuevo: empresa, primera sede y cuenta del dueño en un solo paso. */
export function PaginaRegistro({ despuesDeRegistrar }: PropiedadesPaginaRegistro) {
  const { formulario, enlazar, errores, pendientes, intentoEnviar, enviar, mutacion, reto } =
    useFormularioRegistro();
  const resultado = mutacion.data;

  if (resultado?.ok) {
    return (
      <RegistroExitoso registro={resultado.valor}>
        {despuesDeRegistrar?.(resultado.valor)}
      </RegistroExitoso>
    );
  }

  const errorServicio = resultado && resultado.error.tipo !== 'campos' ? resultado.error : null;
  const enviando = mutacion.isPending || reto.esperando;
  return (
    <div className="space-y-8">
      <EncabezadoPagina
        antetitulo="Crea tu cuenta"
        titulo="Registra tu hotel"
        descripcion="Toma unos dos minutos. Ten a mano el NIT y la razón social de tu RUT. Todos los datos son obligatorios."
      />
      {errorServicio ? (
        // Una clave por envío: cada intento fallido vuelve a llevar el foco al aviso.
        <AvisoServicio key={mutacion.submittedAt} error={errorServicio} />
      ) : null}
      {intentoEnviar && errores.length > 0 && !mutacion.isPending ? (
        <ResumenErrores mensajes={errores.map((e) => e.mensaje)} formulario={formulario} />
      ) : null}
      <Tarjeta aria-label="Datos del registro" className="pb-0">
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
          <BarraAcciones
            fija
            className="pb-(--relleno-tarjeta)"
            estado={<ProgresoFormulario campos={CAMPOS_REGISTRO.length} pendientes={pendientes} />}
          >
            <Boton type="submit" cargando={enviando}>
              {textoBoton(mutacion.isPending, reto.esperando)}
            </Boton>
          </BarraAcciones>
        </form>
      </Tarjeta>
    </div>
  );
}

function textoBoton(enviando: boolean, esperandoReto: boolean): string {
  if (enviando) return 'Registrando tu hotel…';
  return esperandoReto ? 'Verificando…' : 'Registrar mi hotel';
}
