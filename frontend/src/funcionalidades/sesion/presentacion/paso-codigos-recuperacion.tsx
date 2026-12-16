import { Boton } from '@/compartido/ui/boton';
import { Casilla } from '@/compartido/ui/casilla';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Icono } from '@/compartido/ui/iconos';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { codigoRecuperacionEnGrupos } from '../dominio/codigo-verificacion';

import { useCodigosRecuperacion } from './use-codigos-recuperacion';

export interface PropiedadesPasoCodigosRecuperacion {
  readonly codigos: readonly string[];
  /** Correo o usuario, para que el archivo diga de qué cuenta son. */
  readonly cuenta: string;
  readonly alContinuar: () => void;
  /** Sobre el título: al entrar dice que se activó; en Tu cuenta, que son nuevos (#176). */
  readonly antetitulo?: string;
  readonly textoContinuar?: string;
}

/** Cada código en una sola línea, en grupos de 4, para copiarlo a mano sin confundirlo con otro. */
function ListaCodigos({ codigos }: { readonly codigos: readonly string[] }) {
  return (
    <ol className="grid grid-cols-1 gap-x-6 gap-y-2 font-mono text-base tabular-nums min-[400px]:grid-cols-2">
      {codigos.map((codigo) => (
        <li key={codigo} className="whitespace-nowrap select-all">
          {codigoRecuperacionEnGrupos(codigo)}
        </li>
      ))}
    </ol>
  );
}

/**
 * Los 10 códigos de recuperación (#62), que se ven esta única vez. No deja seguir sin confirmar que los
 * guardó: sin celular ni códigos, recuperar la cuenta requiere ayuda de soporte.
 */
export function PasoCodigosRecuperacion({
  codigos,
  cuenta,
  alContinuar,
  antetitulo = 'Verificación activada',
  textoContinuar = 'Continuar',
}: PropiedadesPasoCodigosRecuperacion) {
  const { copiado, copiar, guardados, setGuardados, descargar } = useCodigosRecuperacion(
    codigos,
    cuenta,
  );
  return (
    <>
      <EncabezadoPagina
        antetitulo={antetitulo}
        titulo="Guarda tus códigos de recuperación"
        descripcion="Si pierdes o cambias tu celular, cada código te deja entrar una vez. Es la única vez que los verás: anótalos en papel, imprímelos o descárgalos en tu computador."
      />
      <Tarjeta aria-label="Códigos de recuperación" className="space-y-5">
        <ListaCodigos codigos={codigos} />
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={descargar}>
            Descargar (.txt)
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              window.print();
            }}
          >
            Imprimir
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
          {textoContinuar}
        </Boton>
      </Tarjeta>
    </>
  );
}
