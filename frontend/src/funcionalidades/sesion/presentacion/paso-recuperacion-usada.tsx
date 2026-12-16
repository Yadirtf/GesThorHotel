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
      <Aviso
        tono={pocos ? 'advertencia' : 'info'}
        titulo={restantes === 1 ? 'Te queda 1 código' : `Te quedan ${restantes} códigos`}
      >
        <p>
          Ese código ya no sirve. Si recuperaste tu celular, sigue entrando con la app.{' '}
          {pocos ? 'Te quedan pocos: guarda bien los que quedan y cuida tu celular.' : null}
        </p>
      </Aviso>
      <Boton className="w-full" autoFocus onClick={alContinuar}>
        Continuar
      </Boton>
    </>
  );
}
