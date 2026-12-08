// sentry-solo-en-observabilidad: un módulo envía a Sentry sin pasar por ReportadorErrores.
import { captureException } from '@sentry/node';

export const reportar = captureException;
