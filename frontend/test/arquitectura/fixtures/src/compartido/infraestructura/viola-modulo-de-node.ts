// Viola: el código del navegador no usa módulos de Node (solo las pruebas pueden).
import { readFileSync } from 'node:fs';

export const leer = readFileSync;
