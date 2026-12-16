import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

/**
 * Tras entrar con un código de recuperación (#62): cuántos le quedan, antes de seguir. Si no fue la persona,
 * este aviso es la primera señal de que alguien tiene sus códigos.
 */
export function PasoRecuperacionUsada({
  restantes,
  alContinuar,
}: {
  readonly restantes: number;
  readonly alContinuar: () => void;
}) {
  const pocos = restantes <= 3;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Verificación en dos pasos"
        titulo="Entraste con un código de recuperación"
      />
      <Aviso tono={pocos ? 'advertencia' : 'info'} titulo={tituloRestantes(restantes)}>
        <p>
          {restantes === 0
            ? 'Si tienes tu celular, genera códigos nuevos en Tu cuenta apenas entres. Si no lo tienes, pídele a un dueño del hotel que restablezca tu verificación desde Equipo.'
            : `Ese código ya no sirve. Si perdiste tu celular, cámbialo en Tu cuenta.${pocos ? ' Te quedan pocos: genera códigos nuevos ahí mismo.' : ''}`}
        </p>
        <p>
          ¿No fuiste tú? Genera códigos nuevos en Tu cuenta (los demás dejarán de servir) y
          escríbenos.
        </p>
      </Aviso>
      <Boton className="w-full" autoFocus onClick={alContinuar}>
        Continuar
      </Boton>
    </>
  );
}

const tituloRestantes = (restantes: number): string =>
  restantes === 0
    ? 'Ya no te quedan códigos'
    : restantes === 1
      ? 'Te queda 1 código'
      : `Te quedan ${restantes} códigos`;
