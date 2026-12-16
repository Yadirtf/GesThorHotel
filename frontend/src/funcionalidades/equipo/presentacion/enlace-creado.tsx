import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton, clasesBaseBoton, estilosVarianteBoton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import type { EnlaceInvitacion } from '../dominio/equipo';
import { fechaConHora } from './textos-equipo';

/** El token va en el fragmento (#): el navegador no lo manda al servidor ni queda en registros (ADR-0013). */
export function enlaceDeInvitacion(origen: string, token: string): string {
  return `${origen}/invitacion#${token}`;
}

export function mensajeWhatsApp(nombre: string, enlace: EnlaceInvitacion, url: string): string {
  const primerNombre = nombre.trim().split(/\s+/)[0] ?? nombre;
  return [
    `Hola ${primerNombre}, te invito a unirte a nuestro equipo en GesThorHotel.`,
    `Tu usuario será ${enlace.usuario}.`,
    `Abre este enlace para crear tu contraseña (sirve una sola vez y vence el ${fechaConHora(enlace.venceEn)}):`,
    url,
  ].join('\n');
}

/** Copia al portapapeles y recuerda si se pudo: sin permiso o sin portapapeles, se muestra para copiar a mano. */
function useCopiar(texto: string): readonly ['si' | 'no' | null, () => void] {
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null);
  const copiar = () => {
    // En http o en navegadores viejos no hay portapapeles: el campo de respaldo aparece igual.
    if (typeof navigator.clipboard === 'undefined') {
      setCopiado('no');
      return;
    }
    navigator.clipboard.writeText(texto).then(
      () => {
        setCopiado('si');
      },
      () => {
        setCopiado('no');
      },
    );
  };
  return [copiado, copiar];
}

/**
 * Enviar el mensaje. En el celular abre el menú de compartir del sistema (ahí está WhatsApp) sin pasar el
 * enlace por una dirección web: así no queda en el historial del navegador de quien invita. Donde no hay menú
 * de compartir (escritorio), abre WhatsApp Web.
 */
function BotonEnviar({ mensaje }: { readonly mensaje: string }) {
  if (typeof navigator.share === 'function') {
    return (
      <Boton
        onClick={() => {
          navigator.share({ text: mensaje }).catch(() => undefined);
        }}
      >
        <Icono nombre="compartir" />
        Enviar por WhatsApp
      </Boton>
    );
  }
  return (
    <a
      href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(clasesBaseBoton, estilosVarianteBoton.primario)}
    >
      <Icono nombre="compartir" />
      Enviar por WhatsApp
    </a>
  );
}

export interface PropiedadesEnlaceCreado {
  readonly nombre: string;
  readonly enlace: EnlaceInvitacion;
  /** Origen de la app (https://app…); se inyecta para probar sin ventana. */
  readonly origen?: string;
}

/**
 * Lo que se hace justo después de invitar: mandar el enlace. WhatsApp primero, porque es como se habla con el
 * personal en Colombia; copiar para cualquier otro medio. El usuario se destaca porque es lo que escribirá
 * para entrar el resto de los días.
 */
export function EnlaceCreado({
  nombre,
  enlace,
  origen = globalThis.location.origin,
}: PropiedadesEnlaceCreado) {
  const url = enlaceDeInvitacion(origen, enlace.token);
  const [copiado, copiar] = useCopiar(url);
  return (
    <div className="space-y-5">
      <div className="rounded-tarjeta bg-superficie-alterna p-4">
        <p className="text-texto-suave">Su usuario para entrar</p>
        <p className="text-subtitulo font-semibold tracking-wide break-all text-texto">
          {enlace.usuario}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <BotonEnviar mensaje={mensajeWhatsApp(nombre, enlace, url)} />
        <Boton variante="secundario" onClick={copiar}>
          <Icono nombre={copiado === 'si' ? 'check' : 'copiar'} />
          {copiado === 'si' ? 'Enlace copiado' : 'Copiar enlace'}
        </Boton>
      </div>
      <p role="status" className="sr-only">
        {copiado === 'si' ? 'Enlace copiado' : ''}
      </p>
      {copiado === 'no' ? (
        <Campo
          etiqueta="Enlace de invitación"
          ayuda="Tu navegador no dejó copiarlo: mantén presionado el enlace para copiarlo."
          readOnly
          value={url}
          onFocus={(evento) => {
            evento.currentTarget.select();
          }}
        />
      ) : null}
      <Aviso tono="info" titulo={`Vence el ${fechaConHora(enlace.venceEn)}`}>
        <p>
          Sirve una sola vez. Si se pierde o vence, genera uno nuevo desde Tu equipo: el anterior
          deja de servir.
        </p>
      </Aviso>
    </div>
  );
}
