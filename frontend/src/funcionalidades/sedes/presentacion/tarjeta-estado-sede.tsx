import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { DialogoConfirmar, type Confirmacion } from '@/compartido/ui/dialogo-confirmar';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Sede } from '../dominio/sede';
import { AvisoErrorSedes } from './aviso-error-sedes';
import { useCasosSedes } from './contexto-sedes';
import { useAccionSedes } from './use-sedes';

const confirmacionDe = (sede: Sede): Confirmacion =>
  sede.estado === 'activa'
    ? {
        titulo: `¿Desactivar ${sede.nombre}?`,
        descripcion:
          'Nadie podrá entrar a trabajar en ella. Sus datos y los roles de su equipo se conservan para cuando la reactives.',
        boton: 'Desactivar sede',
        variante: 'peligro',
      }
    : {
        titulo: `¿Reactivar ${sede.nombre}?`,
        descripcion: 'Su equipo vuelve a entrar con los roles que tenía.',
        boton: 'Reactivar sede',
        variante: 'primario',
      };

const TEXTO_ACTIVA = 'Activa: su equipo entra a trabajar en ella.';
const TEXTO_INACTIVA = 'Inactiva: nadie entra a trabajar en ella. Sus datos y roles se conservan.';
const hechoDe = (sede: Sede): string =>
  sede.estado === 'activa'
    ? `${sede.nombre} quedó inactiva`
    : `${sede.nombre} está activa otra vez`;

/**
 * Desactivar o reactivar, siempre con confirmación. La única sede activa no se puede desactivar: el botón no
 * se ofrece y se dice por qué. Al terminar, la ruta lleva de vuelta a la lista con el resultado.
 */
export function TarjetaEstadoSede({
  sede,
  unicaActiva,
  alTerminar,
}: {
  readonly sede: Sede;
  readonly unicaActiva: boolean;
  readonly alTerminar: (mensaje: string) => void;
}) {
  const casos = useCasosSedes();
  const [abierta, setAbierta] = useState<Confirmacion | null>(null);
  const activa = sede.estado === 'activa';
  const accion = useAccionSedes(() =>
    casos.cambiarEstado(sede.sedeId, activa ? 'inactiva' : 'activa'),
  );
  const resultado = accion.data;
  return (
    <Tarjeta aria-labelledby="titulo-estado-sede" className="space-y-4">
      <h2 id="titulo-estado-sede" className="font-titulo text-subtitulo font-semibold">
        Estado
      </h2>
      <p className="text-texto-suave">{activa ? TEXTO_ACTIVA : TEXTO_INACTIVA}</p>
      {resultado?.ok === false ? <AvisoErrorSedes error={resultado.error} /> : null}
      {activa && unicaActiva ? (
        <p className="text-texto-suave">Es tu única sede activa: tu hotel necesita al menos una.</p>
      ) : (
        <Boton
          variante={activa ? 'secundario' : 'primario'}
          className={activa ? 'text-peligro-texto' : undefined}
          onClick={() => {
            accion.reset();
            setAbierta(confirmacionDe(sede));
          }}
        >
          {activa ? 'Desactivar sede' : 'Reactivar sede'}
        </Boton>
      )}
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={accion.isPending}
        alCancelar={() => {
          setAbierta(null);
        }}
        alConfirmar={() => {
          accion.mutate(undefined, {
            onSuccess: (r) => {
              if (r.ok) alTerminar(hechoDe(sede));
            },
            onSettled: () => {
              setAbierta(null);
            },
          });
        }}
      />
    </Tarjeta>
  );
}
