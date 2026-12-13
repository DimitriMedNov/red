// Red: tu wifi en la barra de GNOME. Ícono de señal con color + retraso a internet en vivo; al hacer
// clic, la red, banda, canal, retraso de los últimos 5 minutos y el registro de velocidad de cada hora
// (que escribe el script medir-red). Avisa cuando la laptop se cambia sola a otra red.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {calidadRetraso, calidadSenal, leerEnlace, ping} from './muestras.js';
import {abrirArchivo, leerHistorial, medirAhora} from './historial.js';
import {crearCargando, crearError, crearSinWifi, crearVista} from './vista.js';

const MUESTREAR_CADA = 5; // s
const MUESTRAS = 60; // 60 × 5 s = 5 minutos en la gráfica
const INTERNET = '1.1.1.1';
const VECINOS = ['clima@dimitrimednov.github.io', 'panel-claude@dimitrimednov.github.io']; // va a su derecha

const Indicador = GObject.registerClass(
class Indicador extends PanelMenu.Button {
    _init() {
        super._init(0.5, 'Red');
        this._enlace = undefined; // undefined = aún no se sabe; null = sin wifi
        this._error = null;
        this._vivo = {router: null, internet: null, retrasos: []};
        this._hist = {filas: [], midiendo: false, aviso: null};
        this._redAnterior = null;
        this._cancelable = new Gio.Cancellable();
        this._ocupado = false;

        const barra = new St.BoxLayout({style_class: 'panel-status-menu-box'});
        this._icono = new St.Icon({icon_name: 'network-wireless-acquiring-symbolic', style_class: 'system-status-icon'});
        this._texto = new St.Label({text: '…', style_class: 'rd-barra-texto', y_align: Clutter.ActorAlign.CENTER});
        // Sin recorte: si la barra se llena, GNOME encoge las etiquetas a su mínimo y el número desaparecía.
        this._texto.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        barra.add_child(this._icono);
        barra.add_child(this._texto);
        this.add_child(barra);

        this.menu.box.add_style_class_name('rd-menu');
        this._contenedor = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false, style_class: 'rd-item'});
        this.menu.addMenuItem(this._contenedor);
        this.menu.connect('open-state-changed', (_m, abierto) => {
            if (abierto) {
                this._leerHistorial();
                this._pintarMenu();
            }
        });

        this._temporizador = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, MUESTREAR_CADA, () => {
            this._muestrear();
            return GLib.SOURCE_CONTINUE;
        });
        this._muestrear();
        this._leerHistorial();
    }

    async _muestrear() {
        if (this._ocupado)
            return; // el ping anterior aún no termina
        this._ocupado = true;
        try {
            const enlace = await leerEnlace(this._cancelable);
            const [router, internet] = enlace
                ? await Promise.all([ping(enlace.puerta, this._cancelable), ping(INTERNET, this._cancelable)])
                : [null, null];
            this._avisarCambioDeRed(enlace);
            this._enlace = enlace;
            this._error = null;
            this._vivo.router = router;
            this._vivo.internet = internet;
            this._vivo.retrasos = [...this._vivo.retrasos, enlace ? internet : null].slice(-MUESTRAS);
        } catch (e) {
            if (this._cancelable.is_cancelled())
                return;
            this._error = e.message;
        } finally {
            this._ocupado = false;
        }
        this._pintarBarra();
        if (this.menu.isOpen)
            this._pintarMenu();
    }

    _avisarCambioDeRed(enlace) {
        const red = enlace?.red ?? null;
        if (this._redAnterior && red && red !== this._redAnterior)
            Main.notify('Cambiaste de wifi', `Pasaste de ${this._redAnterior} a ${red}.`);
        if (red)
            this._redAnterior = red;
    }

    async _leerHistorial() {
        try {
            this._hist.filas = await leerHistorial();
        } catch (e) {
            this._hist.aviso = `No pude leer el registro: ${e.message}`;
        }
        if (this.menu.isOpen)
            this._pintarMenu();
    }

    async _medir() {
        if (this._hist.midiendo)
            return;
        this._hist.midiendo = true;
        this._hist.aviso = null;
        this._pintarMenu();
        try {
            await medirAhora(this._cancelable);
        } catch (e) {
            if (this._cancelable.is_cancelled())
                return;
            this._hist.aviso = e.message;
        }
        this._hist.midiendo = false;
        await this._leerHistorial();
        this._pintarMenu();
    }

    _pintarBarra() {
        const e = this._enlace;
        if (!e) {
            this._icono.icon_name = 'network-wireless-offline-symbolic';
            this._texto.text = '';
            this._texto.visible = false;
            this.accessible_name = 'Red: sin wifi';
            return;
        }
        const senal = calidadSenal(e.senal);
        const internet = this._vivo.internet;
        this._icono.icon_name = senal.icono;
        this._texto.visible = true;
        this._texto.text = internet === null ? 'sin internet' : `${Math.round(internet)} ms`;
        for (const clase of ['rd-bueno', 'rd-regular', 'rd-malo'])
            this._texto.remove_style_class_name(clase);
        this._texto.add_style_class_name(calidadRetraso(internet));
        this.accessible_name = `Red ${e.red}: señal ${senal.texto.toLowerCase()}, ` +
            (internet === null ? 'sin internet' : `${Math.round(internet)} milisegundos a internet`);
    }

    _pintarMenu() {
        this._contenedor.remove_all_children();
        if (this._error) {
            this._contenedor.add_child(crearError(this._error, () => this._muestrear()));
        } else if (this._enlace === undefined) {
            this._contenedor.add_child(crearCargando());
        } else if (this._enlace === null) {
            this._contenedor.add_child(crearSinWifi(() => {
                this.menu.close();
                Gio.Subprocess.new(['gnome-control-center', 'wifi'], Gio.SubprocessFlags.NONE);
            }));
        } else {
            this._contenedor.add_child(crearVista(this._enlace, this._vivo, this._hist, {
                medir: () => this._medir(),
                abrir: () => {
                    this.menu.close();
                    abrirArchivo();
                },
            }));
        }
    }

    destroy() {
        this._cancelable.cancel();
        if (this._temporizador)
            GLib.source_remove(this._temporizador);
        this._temporizador = 0;
        super.destroy();
    }
});

export default class Red extends Extension {
    enable() {
        this._indicador = new Indicador();
        const caja = Main.panel._rightBox;
        const vecino = VECINOS.map(v => Main.panel.statusArea[v]).find(Boolean);
        const posicion = vecino ? caja.get_children().indexOf(vecino.container) + 1 : 0;
        Main.panel.addToStatusArea(this.uuid, this._indicador, Math.max(0, posicion), 'right');
    }

    disable() {
        this._indicador?.destroy();
        this._indicador = null;
    }
}
