import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Compania } from '../dominio/companias';
import { AvisoDeFallo } from './aviso-error-companias';
import { useCasosCompanias } from './contexto-companias';
import { useAccionCompanias } from './use-companias';

const SIN_GUARDAR: Confirmacion = {
  titulo: '¿Archivar sin guardar tus cambios?',
  descripcion: 'Lo que cambiaste en sus datos se pierde. La empresa sí la puedes volver a usar.',
  boton: 'Archivar sin guardarlos',
  variante: 'peligro',
};

/** No borra nada y se deshace desde la lista: solo pregunta si hay cambios escritos que se perderían. */
export function Archivar({
  compania,
  conCambios,
  alTerminar,
}: {
  readonly compania: Compania;
  readonly conCambios: boolean;
  readonly alTerminar: (archivada: Compania) => void;
}) {
  const casos = useCasosCompanias();
  const [abierta, setAbierta] = useState<Confirmacion | null>(null);
  const accion = useAccionCompanias(() => casos.archivar(compania.companiaId));
  const cerrar = () => {
    setAbierta(null);
  };
  const archivar = () => {
    accion.mutate(undefined, {
      onSuccess: (r) => {
        cerrar();
        if (r.ok) alTerminar(compania);
      },
    });
  };
  return (
    <Tarjeta aria-labelledby="titulo-archivar-compania" className="space-y-3">
      <h2 id="titulo-archivar-compania" className="font-titulo text-subtitulo font-semibold">
        ¿Ya no trabajas con ella?
      </h2>
      <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} />
      <p className="text-texto-suave">
        Archívala para sacarla de la lista. Sus datos se conservan y puedes volver a usarla. Si el
        NIT quedó mal, archívala y registra otra.
      </p>
      <Boton
        variante="secundario"
        className="h-auto max-w-full py-2 whitespace-normal"
        cargando={accion.isPending}
        onClick={() => {
          if (conCambios) setAbierta(SIN_GUARDAR);
          else archivar();
        }}
      >
        Archivar empresa
      </Boton>
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={accion.isPending}
        alCancelar={cerrar}
        alConfirmar={archivar}
      />
    </Tarjeta>
  );
}
