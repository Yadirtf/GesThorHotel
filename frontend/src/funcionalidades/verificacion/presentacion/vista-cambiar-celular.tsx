import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ConectarApp, InstalarApp } from '@/funcionalidades/sesion';

import type { CambioCelular } from '../dominio/verificacion';
import { avisoVerificacion } from './textos-verificacion';
import { useCambiarCelular } from './use-cambiar-celular';

export interface PropiedadesVistaCambiarCelular {
  readonly cambio: CambioCelular;
  readonly alTerminar: () => void;
  readonly alCancelar: () => void;
  /** Cuando el cambio venció: volver a confirmar la identidad para empezarlo de nuevo. */
  readonly alReintentar: () => void;
}

/**
 * Conectar el celular nuevo (#176): el QR y, con su primer código, reemplaza al anterior. Hasta entonces el
 * celular anterior sigue sirviendo, así que cancelar no deja a nadie sin poder entrar.
 */
export function VistaCambiarCelular({
  cambio,
  alTerminar,
  alCancelar,
  alReintentar,
}: PropiedadesVistaCambiarCelular) {
  const { formulario, enlazar, enviar, mutacion, error } = useCambiarCelular(cambio, alTerminar);
  const vencido = error?.tipo === 'cambio-vencido';
  const aviso = error ? avisoVerificacion(error) : null;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Cambiar de celular"
        titulo="Conecta tu celular nuevo"
        descripcion="Tu celular anterior sigue funcionando hasta que confirmes con el código del nuevo. Tienes 15 minutos."
      />
      {aviso ? (
        <Aviso key={mutacion.submittedAt} tono="peligro" titulo={aviso.titulo}>
          <p>{aviso.detalle}</p>
        </Aviso>
      ) : null}
      {vencido ? null : (
        <Tarjeta aria-label="Conectar el celular nuevo" className="space-y-6">
          <InstalarApp />
          <ConectarApp secreto={cambio.secreto} uri={cambio.uri} />
          <form ref={formulario} noValidate onSubmit={enviar} className="space-y-4">
            <CampoPrimerCodigo enlazar={enlazar} />
            <Boton type="submit" className="w-full" cargando={mutacion.isPending}>
              {mutacion.isPending ? 'Confirmando…' : 'Confirmar celular nuevo'}
            </Boton>
          </form>
        </Tarjeta>
      )}
      <Boton
        variante={vencido ? 'primario' : 'secundario'}
        className="mx-auto flex"
        onClick={vencido ? alReintentar : alCancelar}
      >
        {vencido ? 'Empezar de nuevo' : 'Cancelar el cambio'}
      </Boton>
    </>
  );
}

function CampoPrimerCodigo({
  enlazar,
}: {
  readonly enlazar: ReturnType<typeof useCambiarCelular>['enlazar'];
}) {
  return (
    <>
      <p>Escribe el código que muestra la app del celular nuevo para GesThor.</p>
      <Campo
        etiqueta="Código de 6 cifras"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        maxLength={9}
        className="[&_input]:font-mono [&_input]:tracking-widest"
        aria-required
        {...enlazar}
      />
    </>
  );
}
