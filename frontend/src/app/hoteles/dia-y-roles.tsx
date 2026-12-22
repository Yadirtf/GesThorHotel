import { Arco, Disponible, Seccion } from './piezas';
import { MOMENTOS, ROLES } from './textos';

export function UnDia() {
  return (
    <Seccion id="dia" fondo="marca" titulo="Los líos del hotel llegan a la misma hora.">
      <ol className="grid gap-6 lg:grid-cols-5 lg:gap-8">
        {MOMENTOS.map((m) => (
          <li key={m.hora} className="flex gap-4 lg:flex-col">
            <Arco lleno={m.listo} className="text-acento" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-detalle font-semibold text-acento tabular-nums">{m.hora}</p>
                <Disponible listo={m.listo} />
              </div>
              <h3 className="font-semibold text-balance">{m.situacion}</h3>
              <p className="text-sobre-marca-suave">{m.solucion}</p>
            </div>
          </li>
        ))}
      </ol>
    </Seccion>
  );
}

export function Roles() {
  return (
    <Seccion
      id="roles"
      titulo="Cada quien entra a lo suyo."
      entrada="Invitas a tu equipo y le das un rol en cada sede."
    >
      <ul className="divide-y divide-borde lg:grid lg:grid-cols-4 lg:gap-8 lg:divide-y-0">
        {ROLES.map((r) => (
          <li
            key={r.nombre}
            className="space-y-1 py-4 first:pt-0 last:pb-0 lg:space-y-2 lg:border-t-2 lg:border-primario lg:py-5 lg:first:pt-5 lg:last:pb-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-acento-texto">{r.nombre}</h3>
              <Disponible listo={r.listo} />
            </div>
            <p className="font-titulo text-subtitulo font-semibold">{r.pregunta}</p>
            <p className="text-texto-suave">{r.respuesta}</p>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}
