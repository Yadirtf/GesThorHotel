import { Aviso } from '@/compartido/ui/aviso';
import { CampoDinero } from '@/compartido/ui/campo-dinero';

import { textoFalloAbrir } from './textos-errores-caja';
import type { AbrirCaja } from './use-abrir-caja';

/** Con cuánto efectivo se empieza, y qué pasó si no se pudo abrir. */
export function CampoBase({
  abrir,
  ayuda,
  pendiente,
}: {
  readonly abrir: AbrirCaja;
  readonly ayuda: string;
  /** Lo que esperaba a que abriera, y si falla sigue sin hacerse. */
  readonly pendiente?: string;
}) {
  const fallo = abrir.fallo && textoFalloAbrir(abrir.fallo);
  return (
    <>
      {fallo ? (
        <Aviso tono="advertencia" titulo={fallo.titulo}>
          <p>{fallo.detalle}</p>
          {pendiente ? <p>{pendiente}</p> : null}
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
