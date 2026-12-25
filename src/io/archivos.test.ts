import { afterEach, describe, expect, it, vi } from 'vitest';

// El módulo decide al cargarse dónde corre (escritorio, página publicada o navegador),
// así que cada prueba arma su entorno y lo importa de nuevo.
async function cargar(ventana: Record<string, unknown>) {
  vi.resetModules();
  vi.stubGlobal('window', ventana);
  const store = await import('../model/store');
  const tablero = await import('../tablero/acciones');
  const archivos = await import('./archivos');
  store.proyectoNuevo('tablero3d');
  tablero.colocarEnLibre('mcb');
  return { store, archivos };
}

describe('guardar como página publicada', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('entrega el proyecto por el guardado del visor, como .edz.zip', async () => {
    const pedidos: { filename: string; bytes: number }[] = [];
    const save = async (a: { filename: string; data: Uint8Array }) => void pedidos.push({ filename: a.filename, bytes: a.data.byteLength });
    const { store, archivos } = await cargar({ claude: { use: async (n: string) => (n === 'downloads' ? { save } : null) } });
    expect(await archivos.guardarProyecto()).toBe(true);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].filename).toBe('Sin título.edz.zip');
    expect(pedidos[0].bytes).toBeGreaterThan(200);
    expect(store.getState().dirty).toBe(false);
  });

  it('si la persona rechaza el guardado, el proyecto sigue sin guardar y no hay error', async () => {
    const save = async () => Promise.reject({ code: 'declined', message: 'no' });
    const { store, archivos } = await cargar({ claude: { use: async () => ({ save }) } });
    expect(await archivos.guardarProyecto()).toBe(false);
    expect(store.getState()).toMatchObject({ dirty: true, aviso: null });
  });

  it('si el visor no ofrece guardado, lo dice y no da el proyecto por guardado', async () => {
    const { store, archivos } = await cargar({ claude: { use: async () => null } });
    expect(await archivos.guardarProyecto()).toBe(false);
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().aviso).toMatch(/no permite guardar archivos/);
  });

  it('si el visor falla al pedirle el guardado, tampoco lo da por guardado', async () => {
    const { store, archivos } = await cargar({ claude: { use: async () => Promise.reject(new Error('sin respuesta')) } });
    expect(await archivos.guardarProyecto()).toBe(false);
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().aviso).toMatch(/no permite guardar archivos/);
  });
});
