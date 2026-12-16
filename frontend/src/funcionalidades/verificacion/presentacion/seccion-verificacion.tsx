import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { type EstadoVerificacion, POCOS_CODIGOS } from '../dominio/verificacion';

const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' });

export interface PropiedadesSeccionVerificacion {
  readonly estado: EstadoVerificacion;
  readonly alGenerarCodigos: () => void;
  readonly alCambiarCelular: () => void;
}

function AvisoCodigos({ restantes }: { readonly restantes: number }) {
  if (restantes === 0) {
    return (
      <Aviso tono="peligro" titulo="No te quedan códigos de recuperación">
        <p>Genera nuevos: si pierdes el celular, son la única forma de entrar sin ayuda.</p>
      </Aviso>
    );
  }
  if (restantes > POCOS_CODIGOS) return null;
  return (
    <Aviso tono="advertencia" titulo={`Te quedan ${String(restantes)} códigos de recuperación`}>
      <p>
        Genera nuevos antes de que se acaben. Al generarlos, los que te quedan dejarán de servir.
      </p>
    </Aviso>
  );
}

/** Estado de la verificación propia y lo que se puede hacer con ella (#176). Quitarla no se ofrece. */
export function SeccionVerificacion({
  estado,
  alGenerarCodigos,
  alCambiarCelular,
}: PropiedadesSeccionVerificacion) {
  const pocos = estado.codigosRestantes <= POCOS_CODIGOS;
  return (
    <Tarjeta aria-labelledby="titulo-verificacion" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-verificacion" className="font-titulo text-subtitulo font-semibold">
          Verificación en dos pasos
        </h2>
        <InsigniaEstado tono="exito">Activa</InsigniaEstado>
      </div>
      <p className="text-texto-suave">
        Al entrar das tu contraseña y el código de la app de tu celular
        {estado.activadaEn ? `. Activa desde el ${fecha.format(estado.activadaEn)}` : ''}.
        {estado.exigida ? ' Tu rol en el hotel la exige.' : ''}
      </p>
      <p>
        Códigos de recuperación: te quedan <strong>{estado.codigosRestantes}</strong> de 10.
      </p>
      <AvisoCodigos restantes={estado.codigosRestantes} />
      <div className="flex flex-wrap gap-3">
        <Boton variante={pocos ? 'primario' : 'secundario'} onClick={alGenerarCodigos}>
          Generar códigos nuevos
        </Boton>
        <Boton variante="secundario" onClick={alCambiarCelular}>
          Cambiar de celular
        </Boton>
      </div>
      <p className="text-detalle text-texto-suave">
        ¿Perdiste tu celular? Puedes cambiarlo con un código de recuperación. Sin celular ni
        códigos, pídele a un dueño del hotel que restablezca tu verificación desde Equipo.
      </p>
    </Tarjeta>
  );
}

/** Para quien su rol no la pide (recepción, camareras): no es un error, solo se explica. */
export function SinVerificacion() {
  return (
    <Tarjeta aria-labelledby="titulo-verificacion" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-verificacion" className="font-titulo text-subtitulo font-semibold">
          Verificación en dos pasos
        </h2>
        <InsigniaEstado tono="neutro">No la usas</InsigniaEstado>
      </div>
      <p className="text-texto-suave">Tu rol no la pide todavía: entras solo con tu contraseña.</p>
    </Tarjeta>
  );
}
