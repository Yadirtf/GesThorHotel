import { Link } from '@tanstack/react-router';

import { Aviso } from '@/compartido/ui/aviso';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { useListaPropia } from './use-lista-propia';

/** Al llegar a entrar sin señal (#104): qué pasa y, si limpia, cómo volver a su lista. */
export function AvisoSinSenal() {
  const lista = useListaPropia();
  return (
    <Aviso tono="advertencia" titulo="Para entrar necesitas señal" className="mb-6">
      <p>Si ya habías entrado, al volver la señal sigues donde ibas.</p>
      {lista ? (
        <Link to="/limpieza" className={`${clasesEnlaceTexto} -ml-1`}>
          Ver tus habitaciones
        </Link>
      ) : lista === null ? (
        <p>Si limpias, tu lista de hoy se abre donde haya señal.</p>
      ) : null}
    </Aviso>
  );
}
