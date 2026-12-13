// El registro de velocidad: lo escribe el script medir-red (cada hora, por su timer) en ~/medicion-red.csv.
// Aquí solo se lee, y el botón "Medir ahora" corre ese mismo script.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {correr} from './muestras.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

export const ARCHIVO = GLib.build_filenamev([GLib.get_home_dir(), 'medicion-red.csv']);
const SCRIPT = GLib.build_filenamev([GLib.get_home_dir(), '.local', 'bin', 'medir-red']);

const numero = t => (t === '' || t === undefined ? null : Number(t));

/** Las últimas `cuantas` mediciones, de la más vieja a la más nueva. [] si aún no hay. */
export async function leerHistorial(cuantas = 24) {
    let texto;
    try {
        const [bytes] = await Gio.File.new_for_path(ARCHIVO).load_contents_async(null);
        texto = new TextDecoder().decode(bytes);
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            return [];
        throw e;
    }
    return texto.trim().split('\n').slice(1).slice(-cuantas).map(linea => {
        const [fecha, red, banda, canal, senal, retrasoRouter, retrasoInternet, perdida, bajada, subida] =
            linea.split(',');
        return {
            fecha, red, banda, canal: numero(canal), senal: numero(senal),
            retrasoRouter: numero(retrasoRouter), retrasoInternet: numero(retrasoInternet),
            perdida: numero(perdida), bajada: numero(bajada), subida: numero(subida),
        };
    });
}

/** Corre una medición completa (unos 20 s). Lanza un error con el motivo si no se pudo. */
export async function medirAhora(cancelable) {
    if (!GLib.file_test(SCRIPT, GLib.FileTest.IS_EXECUTABLE))
        throw new Error('Falta el medidor: corre install.sh de Red otra vez');
    const {ok, salida} = await correr([SCRIPT], cancelable);
    if (!ok)
        throw new Error('La medición falló');
    return salida.trim();
}

/** Abre el CSV en la app que tengas para hojas de cálculo o texto. */
export function abrirArchivo() {
    Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(ARCHIVO, null), null);
}
