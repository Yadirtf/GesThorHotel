import { Boton } from '@/compartido/ui/boton';

/** Volver a la contraseña: por ejemplo, para entrar con otra cuenta. */
export function BotonVolver({
  alVolver,
  className,
}: {
  readonly alVolver: () => void;
  readonly className?: string;
}) {
  return (
    <Boton variante="fantasma" className={className} onClick={alVolver}>
      Entrar con otra cuenta
    </Boton>
  );
}
