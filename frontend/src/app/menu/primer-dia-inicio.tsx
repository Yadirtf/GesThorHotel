import { useAcceso } from '@/funcionalidades/acceso';
import { PrimerDia } from '@/funcionalidades/primer-dia';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceBoton, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { EnlaceDePaso, quienPrepara } from '../navegacion/siguiente-paso';

/** En Inicio, lo que falta para operar (#91): solo a quien puede hacerlo. Con PIN no: esas pantallas piden la contraseña. */
export function PrimerDiaInicio() {
  const { sesion } = useSesion();
  const acceso = useAcceso();
  if (sesion.estado !== 'activa' || sesion.perfil.conPin) return null;
  const quien = quienPrepara(acceso);
  if (!quien) return null;
  return (
    <PrimerDia
      key={quien.sede.sedeId}
      {...quien}
      enlace={(paso, texto, principal) => (
        <EnlaceDePaso
          paso={paso}
          sedeId={quien.sede.sedeId}
          className={principal ? clasesEnlaceBoton : clasesEnlaceTexto}
        >
          {texto}
        </EnlaceDePaso>
      )}
    />
  );
}
