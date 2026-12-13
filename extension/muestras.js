// Lee el estado del wifi con las mismas herramientas que usarías en la terminal (nmcli, iw, ip, ping),
// sin bloquear la barra: todo corre en procesos aparte y se espera con async.

import Gio from 'gi://Gio';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

export async function correr(argv, cancelable = null) {
    const proceso = Gio.Subprocess.new(argv,
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    const [salida] = await proceso.communicate_utf8_async(null, cancelable);
    return {ok: proceso.get_successful(), salida: salida ?? ''};
}

function canalDe(freq) {
    if (!freq)
        return null;
    if (freq >= 5955)
        return {banda: '6 GHz', canal: Math.round((freq - 5950) / 5)};
    if (freq >= 5000)
        return {banda: '5 GHz', canal: Math.round((freq - 5000) / 5)};
    if (freq === 2484)
        return {banda: '2.4 GHz', canal: 14};
    return {banda: '2.4 GHz', canal: Math.round((freq - 2407) / 5)};
}

/** El wifi conectado ahora, o null si no hay ninguno. */
export async function leerEnlace(cancelable) {
    const {salida} = await correr(['nmcli', '-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device'], cancelable);
    // nmcli -t escapa los ":" de los nombres como "\:"
    const fila = salida.split('\n')
        .map(l => l.split(/(?<!\\):/).map(c => c.replace(/\\:/g, ':')))
        .find(([, tipo, estado]) => tipo === 'wifi' && estado === 'connected');
    if (!fila)
        return null;
    const [disp, , , conexion] = fila;

    const [{salida: enlace}, {salida: ruta}] = await Promise.all([
        correr(['iw', 'dev', disp, 'link'], cancelable),
        correr(['ip', '-4', 'route', 'show', 'default', 'dev', disp], cancelable),
    ]);
    const numero = re => {
        const m = enlace.match(re);
        return m ? Number(m[1]) : null;
    };
    const freq = numero(/freq:\s*([\d.]+)/);
    return {
        disp,
        red: enlace.match(/SSID:\s*(.+)/)?.[1]?.trim() || conexion,
        ...canalDe(freq),
        senal: numero(/signal:\s*(-?\d+)/),
        enlaceBajada: numero(/rx bitrate:\s*([\d.]+)/),
        enlaceSubida: numero(/tx bitrate:\s*([\d.]+)/),
        puerta: ruta.match(/default via (\S+)/)?.[1] ?? null,
    };
}

/** Milisegundos de un ping, o null si no contestó en 1 s. */
export async function ping(destino, cancelable) {
    if (!destino)
        return null;
    const {ok, salida} = await correr(['ping', '-n', '-c', '1', '-W', '1', destino], cancelable);
    const m = salida.match(/time=([\d.]+)/);
    return ok && m ? Number(m[1]) : null;
}

/** Qué tan buena es la señal: texto, ícono de GNOME y nivel 0–3. */
export function calidadSenal(dbm) {
    if (dbm === null)
        return {texto: 'Sin dato', icono: 'network-wireless-signal-none-symbolic', nivel: 0};
    if (dbm >= -55)
        return {texto: 'Excelente', icono: 'network-wireless-signal-excellent-symbolic', nivel: 3};
    if (dbm >= -67)
        return {texto: 'Buena', icono: 'network-wireless-signal-good-symbolic', nivel: 2};
    if (dbm >= -75)
        return {texto: 'Regular', icono: 'network-wireless-signal-ok-symbolic', nivel: 1};
    return {texto: 'Débil', icono: 'network-wireless-signal-weak-symbolic', nivel: 0};
}

/** Qué tan bueno es el retraso a internet: clase de color para la barra. */
export function calidadRetraso(ms) {
    if (ms === null)
        return 'rd-malo';
    if (ms < 50)
        return 'rd-bueno';
    if (ms < 100)
        return 'rd-regular';
    return 'rd-malo';
}
