import { DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';

import { AvisoErrorPin } from './aviso-error-pin';
import { useCasosPin } from './contexto-pin';
import { useAccionPin } from './use-pin';

/** Quitarlo solo deja la contraseña: por eso no la pide. */
export function QuitarPin({
  alCerrar,
  alQuitar,
}: {
  readonly alCerrar: () => void;
  readonly alQuitar: () => void;
}) {
  const casos = useCasosPin();
  const quitar = useAccionPin(() => casos.quitar(), alQuitar);
  return (
    <DialogoConfirmar
      confirmacion={{
        titulo: '¿Quitar tu PIN?',
        descripcion: 'En los dispositivos compartidos volverás a entrar con tu contraseña.',
        boton: 'Quitar PIN',
        variante: 'peligro',
      }}
      cargando={quitar.isPending}
      alConfirmar={() => {
        quitar.mutate(null);
      }}
      alCancelar={alCerrar}
    >
      <AvisoErrorPin
        key={quitar.submittedAt}
        enfocado
        error={quitar.data?.ok === false ? quitar.data.error : null}
        titulo="No se quitó tu PIN"
      />
    </DialogoConfirmar>
  );
}
