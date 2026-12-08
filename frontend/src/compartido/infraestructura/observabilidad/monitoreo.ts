export interface OpcionesMonitoreo {
  readonly dsnSentry: string | undefined;
  readonly nombre: string;
}

/** Reporta un error inesperado de la interfaz. */
export type ReportarError = (error: unknown) => void;

/**
 * Sin DSN no carga nada. Con DSN baja Sentry en segundo plano; los errores que ocurran
 * mientras tanto se reportan apenas termine de cargar.
 */
export function iniciarMonitoreo({ dsnSentry, nombre }: OpcionesMonitoreo): ReportarError {
  if (!dsnSentry) return () => undefined;
  const sentry = import('./sentry-navegador').then((modulo) =>
    modulo.iniciarSentry(dsnSentry, nombre),
  );
  return (error) => {
    void sentry.then((reportar) => {
      reportar(error);
    });
  };
}
