import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { getState } from './model/store';
import { almacenDelNavegador, conectarRecarga, iniciarRespaldo, vaciarRespaldo } from './io/respaldo';
import './styles.css';

// Para revisar el estado desde la consola del navegador y en las pruebas automáticas.
(window as unknown as { __ed?: unknown }).__ed = { getState };

// Aviso al cerrar con cambios sin guardar, también desde la pantalla de inicio. El navegador
// muestra el suyo; en la app de escritorio pregunta el proceso principal.
window.addEventListener('beforeunload', (e) => {
  if (getState().dirty) e.preventDefault();
});

// Respaldo del trabajo sin guardar: se escribe cada pocos segundos y, sin falta,
// cuando la página se oculta o se cierra, que es cuando un teléfono puede descartarla.
iniciarRespaldo(almacenDelNavegador());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && vaciarRespaldo());
window.addEventListener('pagehide', vaciarRespaldo);
conectarRecarga(window.claude?.hot);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// La WebApp se instala y funciona sin conexión. En la app de escritorio no hace falta.
// La versión de un solo archivo tampoco lo usa: no tiene archivos que guardar en caché.
if (import.meta.env.PROD && import.meta.env.MODE !== 'unico' && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      // Con calma, después de abrir: se vuelve a pedir lo que se cargó antes de que el
      // service worker tomara el control y se baja el motor 3D, que va en un archivo
      // aparte. Así toda la app, incluido el simulador, queda disponible sin conexión.
      setTimeout(() => {
        const propios = performance
          .getEntriesByType('resource')
          .map((r) => r.name)
          .filter((u) => u.startsWith(location.origin));
        for (const url of new Set([location.href, ...propios])) void fetch(url).catch(() => {});
        void import('./tablero/Vista3D').catch(() => {});
      }, 3000);
    })
    .catch(() => {
      /* sin service worker la app sigue funcionando con conexión */
    });
}
