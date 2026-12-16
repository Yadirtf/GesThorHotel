import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { Resultado } from '@gesthor/dominio';

import type { CasosEquipo } from '../aplicacion/casos-equipo';
import type { Gestor } from '../dominio/alcance';
import type { ErrorEquipo, Miembro } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { useCasosEquipo } from './contexto-equipo';
import { DialogoConfirmar, type Confirmacion } from '@/compartido/ui/dialogo-confirmar';
import { useAccionEquipo } from './use-equipo';

interface Opcion extends Confirmacion {
  /** Lo que se anuncia cuando salió bien. */
  readonly hecho: string;
  readonly hacer: () => Promise<Resultado<void, ErrorEquipo>>;
}

/** Lo que quien gestiona puede cambiar del acceso de esta persona, con el texto de su confirmación. */
function opcionesDeAcceso(casos: CasosEquipo, gestor: Gestor, miembro: Miembro): Opcion[] {
  const { miembroId: id, nombre } = miembro;
  const opciones: Opcion[] = [];
  const activo = miembro.estado === 'activo';
  if (gestor.esDueno && activo && miembro.esDueno) {
    opciones.push({
      titulo: `¿Quitar a ${nombre} como dueño?`,
      descripcion: 'Dejará de ver todas las sedes. Luego podrás darle un rol en cada una.',
      boton: 'Quitar como dueño',
      hecho: `${nombre} ya no es dueño`,
      variante: 'secundario',
      hacer: () => casos.cambiarDueno(id, false),
    });
  } else if (gestor.esDueno && activo) {
    opciones.push({
      titulo: `¿Hacer dueño a ${nombre}?`,
      descripcion:
        'Podrá hacer todo en todas las sedes, incluso nombrar o quitar dueños. Hazlo solo con socios.',
      boton: 'Hacer dueño',
      hecho: `${nombre} ahora es dueño`,
      variante: 'secundario',
      hacer: () => casos.cambiarDueno(id, true),
    });
  }
  if (activo) {
    opciones.push({
      titulo: `¿Dar de baja a ${nombre}?`,
      descripcion:
        'Dejará de entrar de inmediato, en cualquier celular o computador. Lo que hizo queda en el historial.',
      boton: 'Dar de baja',
      hecho: `${nombre} ya no puede entrar`,
      variante: 'peligro',
      hacer: () => casos.cambiarEstado(id, 'inactivo'),
    });
  } else if (gestor.esDueno) {
    opciones.push({
      titulo: `¿Reactivar a ${nombre}?`,
      descripcion: 'Podrá volver a entrar con su usuario y contraseña, con los roles que tenía.',
      boton: 'Reactivar',
      hecho: `${nombre} puede volver a entrar`,
      variante: 'primario',
      hacer: () => casos.cambiarEstado(id, 'activo'),
    });
  }
  return opciones;
}

/**
 * Lo que cambia quién es en la empresa, siempre con confirmación: nombrar o quitar dueño (solo un dueño) y dar
 * de baja o reactivar (reactivar, solo un dueño). Dar de baja corta sus sesiones al instante.
 */
export function TarjetaAccesoMiembro({
  sedeId,
  gestor,
  miembro,
}: {
  readonly sedeId: string;
  readonly gestor: Gestor;
  readonly miembro: Miembro;
}) {
  const casos = useCasosEquipo();
  const [abierta, setAbierta] = useState<Opcion | null>(null);
  const accion = useAccionEquipo(sedeId, (opcion: Opcion) => opcion.hacer());
  const opciones = opcionesDeAcceso(casos, gestor, miembro);
  if (opciones.length === 0) return null;
  const resultado = accion.data;
  return (
    <Tarjeta aria-labelledby="titulo-acceso" className="space-y-4">
      <h2 id="titulo-acceso" className="font-titulo text-subtitulo font-semibold">
        Acceso
      </h2>
      {resultado?.ok === false ? <AvisoErrorEquipo error={resultado.error} /> : null}
      {resultado?.ok ? <Aviso tono="exito" titulo={accion.variables.hecho} /> : null}
      <div className="flex flex-wrap gap-3">
        {opciones.map((o) => (
          <Boton
            key={o.boton}
            // El rojo sólido queda para el botón del diálogo: en la tarjeta no debe ser lo que más llama.
            variante={o.variante === 'peligro' ? 'secundario' : o.variante}
            className={o.variante === 'peligro' ? 'text-peligro-texto' : undefined}
            onClick={() => {
              accion.reset();
              setAbierta(o);
            }}
          >
            {o.boton}
          </Boton>
        ))}
      </div>
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={accion.isPending}
        alCancelar={() => {
          setAbierta(null);
        }}
        alConfirmar={() => {
          if (abierta)
            accion.mutate(abierta, {
              onSettled: () => {
                setAbierta(null);
              },
            });
        }}
      />
    </Tarjeta>
  );
}
