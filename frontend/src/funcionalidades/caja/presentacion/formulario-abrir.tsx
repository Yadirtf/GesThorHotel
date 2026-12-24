import { Boton } from '@/compartido/ui/boton';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { MiCaja } from '../dominio/caja';
import { AvisoOtrasAbiertas } from './aviso-otras-abiertas';
import { CampoBase } from './campo-base';
import { useAbrirCaja } from './use-abrir-caja';

export function FormularioAbrir({
  otras,
  ahora,
  alAbrir,
}: {
  readonly otras: MiCaja['otrasAbiertas'];
  readonly ahora: number;
  readonly alAbrir: () => void;
}) {
  const abrir = useAbrirCaja();
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(evento) => {
        evento.preventDefault();
        const formulario = evento.currentTarget;
        void abrir.abrir().then((lista) => {
          if (lista) alAbrir();
          else enfocarPrimerError(formulario);
        });
      }}
    >
      <AvisoOtrasAbiertas otras={otras} ahora={ahora} />
      <CampoBase
        abrir={abrir}
        ayuda="Cuenta los billetes y monedas del cajón. Si empiezas sin efectivo, escribe 0."
      />
      <Boton type="submit" cargando={abrir.abriendo} className="w-full">
        {abrir.abriendo ? 'Abriendo tu caja…' : 'Abrir mi caja'}
      </Boton>
      <p className="text-detalle text-texto-suave">
        Por ahora puedes registrar pagos sin abrirla, pero no entrarán en ningún cierre. Pronto será
        necesaria.
      </p>
    </form>
  );
}
