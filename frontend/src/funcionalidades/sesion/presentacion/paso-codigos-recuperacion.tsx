import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Casilla } from '@/compartido/ui/casilla';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useCopiar } from '@/compartido/ui/use-copiar';

import { textoCodigosRecuperacion } from '../dominio/codigo-verificacion';

export interface PropiedadesPasoCodigosRecuperacion {
  readonly codigos: readonly string[];
  /** Correo o usuario, para que el archivo diga de qué cuenta son. */
  readonly cuenta: string;
  readonly alContinuar: () => void;
}

/** Descarga los códigos en un .txt; no pasan por ningún servidor. */
function descargar(texto: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'gesthor-codigos-de-recuperacion.txt';
  enlace.click();
  URL.revokeObjectURL(url);
}

/**
 * Los 10 códigos de recuperación (#62), que se ven esta única vez. No deja seguir sin confirmar que los
 * guardó: sin teléfono ni códigos, recuperar la cuenta requiere ayuda de soporte.
 */
export function PasoCodigosRecuperacion({
  codigos,
  cuenta,
  alContinuar,
}: PropiedadesPasoCodigosRecuperacion) {
  const texto = textoCodigosRecuperacion(codigos, cuenta);
  const [copiado, copiar] = useCopiar(texto);
  const [guardados, setGuardados] = useState(false);
  return (
    <>
      <EncabezadoPagina
        antetitulo="Verificación activada"
        titulo="Guarda tus códigos de recuperación"
        descripcion="Si pierdes o cambias tu celular, cada código te deja entrar una vez. Es la única vez que los verás: guárdalos fuera del teléfono."
      />
      <Tarjeta aria-label="Códigos de recuperación" className="space-y-5">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-base tracking-wider">
          {codigos.map((codigo) => (
            <li key={codigo} className="select-all">
              {codigo}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="secundario"
            onClick={() => {
              descargar(texto);
            }}
          >
            Descargar (.txt)
          </Boton>
          <Boton variante="secundario" onClick={copiar}>
            <Icono nombre={copiado === 'si' ? 'check' : 'copiar'} />
            {copiado === 'si' ? 'Copiados' : 'Copiar'}
          </Boton>
        </div>
        {copiado === 'no' ? (
          <p role="status" className="text-texto-suave">
            No se pudo copiar: descárgalos o anótalos a mano.
          </p>
        ) : null}
        <Casilla
          etiqueta="Ya los guardé en un lugar seguro"
          checked={guardados}
          onChange={(evento) => {
            setGuardados(evento.target.checked);
          }}
        />
        <Boton className="w-full" disabled={!guardados} onClick={alContinuar}>
          Continuar
        </Boton>
      </Tarjeta>
    </>
  );
}
