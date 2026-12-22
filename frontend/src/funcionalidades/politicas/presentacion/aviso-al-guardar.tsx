import type { Resultado } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorPoliticas, PoliticasVigentes } from '../dominio/politicas';
import { FrasesHuesped } from './frases-huesped';

/** Por qué no se guardó, enfocado y a la vista. Los errores de un campo se marcan en el campo. */
export function AvisoAlGuardar({
  resultado,
  clave,
  alUsarOtras,
}: {
  readonly resultado: Resultado<unknown, ErrorPoliticas> | undefined;
  /** Cambia en cada envío, para que tome el foco otra vez. */
  readonly clave: number;
  readonly alUsarOtras: (otras: PoliticasVigentes) => void;
}) {
  if (!resultado || resultado.ok || resultado.error.tipo === 'datos') return null;
  const { error } = resultado;
  if (error.tipo === 'cambio-otro') {
    return (
      <ZonaEnfocada key={clave}>
        <Aviso tono="advertencia" titulo="Alguien más cambió estas políticas">
          <p>Lo que elegiste sigue aquí. Ahora dicen:</p>
          <div className="my-3 border-l-2 border-borde pl-3">
            <FrasesHuesped politicas={error.ahora} />
          </div>
          <p>Si guardas otra vez, quedan las tuyas.</p>
          <Boton
            variante="secundario"
            className="mt-3"
            onClick={() => {
              alUsarOtras(error.ahora);
            }}
          >
            Usar las de ahora
          </Boton>
        </Aviso>
      </ZonaEnfocada>
    );
  }
  const [titulo, detalle] = textos(error.tipo);
  return (
    <ZonaEnfocada key={clave}>
      <Aviso tono={error.tipo === 'sin-permiso' ? 'info' : 'peligro'} titulo={titulo}>
        <p>{detalle}</p>
        {error.tipo === 'sin-permiso' ? null : <p>Lo que elegiste sigue aquí.</p>}
      </Aviso>
    </ZonaEnfocada>
  );
}

function textos(tipo: ErrorPoliticas['tipo']): readonly [titulo: string, detalle: string] {
  if (tipo === 'sin-permiso') {
    return ['Las políticas las define el administrador', 'Si hay algo por corregir, pídeselo.'];
  }
  return tipo === 'sin-conexion'
    ? ['No hay conexión', 'Revisa tu internet y vuelve a intentarlo.']
    : ['Algo salió mal de nuestro lado', 'Vuelve a intentarlo en un momento.'];
}
