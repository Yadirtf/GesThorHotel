import type { ComponentProps } from 'react';

import { textoALas } from '@/compartido/dominio/textos-tiempo';
import { EstadoEnVivo } from '@/compartido/ui/estado-en-vivo';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';

import { textoServicioCaido, textoSinRespuesta, textoSinSenal } from './textos-envio';
import type { useColaPropia } from './use-cola';

export type LecturaDeLista = ComponentProps<typeof EstadoLectura> & {
  /** Es la guardada y aún no hay sesión con qué enviar ni leer: no se ofrece hacerlo a mano. */
  readonly sinSesion?: boolean;
};

/** La línea bajo el título: si hay señal, si falta enviar algo y si lo que se ve es de ahora. No cambia en cada intento: movería los botones. */
export function EstadoEnvio({
  cola: {
    faltan,
    corte,
    enviando,
    cola: { pedirEnvio },
  },
  porLimpiar,
  lectura,
}: {
  readonly cola: ReturnType<typeof useColaPropia>;
  /** Queda alguna sucia. */
  readonly porLimpiar: boolean;
  readonly lectura: LecturaDeLista;
}) {
  const sinSenal = lectura.fallo === 'sin-conexion' || corte === 'sin-conexion';
  if (sinSenal && !lectura.enPausa) {
    return (
      <EstadoEnVivo
        situacion="pausa"
        texto={textoSinSenal(faltan, porLimpiar, textoALas(lectura.leidoEn))}
      />
    );
  }
  if (lectura.sinSesion) {
    return (
      <EstadoEnVivo
        situacion="atrasado"
        texto={
          faltan > 0 ? textoServicioCaido(faltan) : textoSinRespuesta(textoALas(lectura.leidoEn))
        }
      />
    );
  }
  if (corte === 'servicio' && faltan > 0) {
    return (
      <EstadoEnVivo
        situacion="atrasado"
        texto={textoServicioCaido(faltan)}
        accion={{
          texto: 'Enviar ahora',
          enCurso: enviando ? 'Enviando…' : null,
          alTocar: pedirEnvio,
        }}
      />
    );
  }
  return <EstadoLectura {...lectura} />;
}
