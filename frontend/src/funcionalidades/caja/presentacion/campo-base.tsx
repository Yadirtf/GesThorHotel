import { Aviso } from '@/compartido/ui/aviso';
import { CampoDinero } from '@/compartido/ui/campo-dinero';

import { textoFalloAbrir } from './textos-errores-caja';
import type { AbrirCaja } from './use-abrir-caja';

/** Con cuánto efectivo se empieza, y qué pasó si no se pudo abrir. */
export function CampoBase({ abrir, ayuda }: { readonly abrir: AbrirCaja; readonly ayuda: string }) {
  const fallo = abrir.fallo && textoFalloAbrir(abrir.fallo);
  return (
    <>
      {fallo ? (
        <Aviso tono="advertencia" titulo={fallo.titulo}>
          <p>{fallo.detalle}</p>
        </Aviso>
      ) : null}
      <CampoDinero
        etiqueta="¿Con cuánto efectivo empiezas?"
        ayuda={ayuda}
        cifras={abrir.cifras}
        alCambiar={abrir.cambiar}
        error={abrir.error}
      />
    </>
  );
}
