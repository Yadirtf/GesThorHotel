import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { ErrorVerificacion, Identidad } from '../dominio/verificacion';
import { useCasosVerificacion } from './contexto-verificacion';
import { DialogoIdentidad } from './dialogo-identidad';
import { avisoVerificacion } from './textos-verificacion';
import { useAccionVerificacion } from './use-verificacion';

export interface PropiedadesTarjetaRestablecer {
  readonly miembroId: string;
  readonly nombre: string;
}

/** Errores que no se arreglan escribiendo otra vez: se cierran el diálogo y se explican en la tarjeta. */
const esDeRegla = (e: ErrorVerificacion) => e.tipo === 'rechazado' || e.tipo === 'sin-permiso';

/** Restablecer con la identidad del dueño; lo que no se arregla escribiendo otra vez cierra el diálogo. */
function useRestablecer(miembroId: string) {
  const casos = useCasosVerificacion();
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; error: ErrorVerificacion | null } | null>(null);
  const accion = useAccionVerificacion((i: Identidad) => casos.restablecer(miembroId, i));
  const error = accion.data?.ok === false ? accion.data.error : null;
  const confirmar = (identidad: Identidad) => {
    accion.mutate(identidad, {
      onSuccess: (r) => {
        if (r.ok || esDeRegla(r.error)) {
          setAbierto(false);
          setAviso({ ok: r.ok, error: r.ok ? null : r.error });
          // La contraseña y el código del dueño no se quedan en memoria (variables de la mutación).
          accion.reset();
        }
      },
    });
  };
  const abrir = () => {
    accion.reset();
    setAviso(null);
    setAbierto(true);
  };
  return { abierto, setAbierto, aviso, accion, error, confirmar, abrir };
}

/**
 * En la ficha de un miembro, solo para un dueño (#176): si perdió el celular y sus códigos, restablecer su
 * verificación. La conectará de nuevo al entrar; sus sesiones abiertas se cierran. Pide la identidad del dueño.
 */
export function TarjetaRestablecerVerificacion({
  miembroId,
  nombre,
}: PropiedadesTarjetaRestablecer) {
  const { abierto, setAbierto, aviso, accion, error, confirmar, abrir } = useRestablecer(miembroId);
  const texto = aviso?.error ? avisoVerificacion(aviso.error) : null;
  return (
    <Tarjeta aria-labelledby="titulo-restablecer" className="space-y-4">
      <h2 id="titulo-restablecer" className="font-titulo text-subtitulo font-semibold">
        Verificación en dos pasos
      </h2>
      {aviso?.ok ? (
        <Aviso tono="exito" titulo={`${nombre} conectará su celular de nuevo al entrar`}>
          <p>
            Cerramos sus sesiones abiertas. Avísale: la próxima vez que entre, con su contraseña,
            conectará la app en su celular.
          </p>
        </Aviso>
      ) : null}
      {texto ? (
        <Aviso tono="advertencia" titulo="No se pudo restablecer">
          <p>{texto.detalle}</p>
        </Aviso>
      ) : null}
      {aviso?.ok ? null : <OfrecerRestablecer alAbrir={abrir} />}
      <DialogoIdentidad
        key={String(abierto)}
        abierto={abierto}
        titulo={`¿Restablecer la verificación de ${nombre}?`}
        descripcion="Confírmalo con tu contraseña y el código de tu app. Cerraremos sus sesiones abiertas."
        boton="Restablecer"
        variante="peligro"
        cargando={accion.isPending}
        error={error && !esDeRegla(error) ? error : null}
        alConfirmar={confirmar}
        alCancelar={() => {
          setAbierto(false);
        }}
      />
    </Tarjeta>
  );
}

function OfrecerRestablecer({ alAbrir }: { readonly alAbrir: () => void }) {
  return (
    <>
      <p className="text-texto-suave">
        Si perdió su celular y no tiene códigos de recuperación, restablece su verificación: la
        próxima vez que entre conectará la app otra vez.
      </p>
      <Boton variante="secundario" onClick={alAbrir}>
        Restablecer verificación
      </Boton>
    </>
  );
}
