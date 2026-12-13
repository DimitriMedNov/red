// Lo que se ve al abrir el menú: tarjeta de la conexión, retraso en vivo e historial de velocidad.
// También las pantallas sin datos: cargando (esqueleto), sin wifi (vacío) y error.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {calidadRetraso, calidadSenal} from './muestras.js';
import {crearBarrasVelocidad, crearLineaRetraso} from './grafica.js';

const VERTICAL = {orientation: Clutter.Orientation.VERTICAL};
const ms = v => (v === null || v === undefined ? '—' : `${Math.round(v)} ms`);
const mbps = v => (v === null || v === undefined ? '—' : `${v.toFixed(1)} Mb/s`);

function etiqueta(texto, clase, params = {}) {
    return new St.Label({text: texto, style_class: clase, y_align: Clutter.ActorAlign.CENTER, ...params});
}

function tarjeta(titulo) {
    const caja = new St.BoxLayout({style_class: 'rd-tarjeta', ...VERTICAL});
    caja.add_child(etiqueta(titulo.toUpperCase(), 'rd-tarjeta-titulo'));
    return caja;
}

function dato(nombre, valor, claseValor = '') {
    const caja = new St.BoxLayout({style_class: 'rd-dato', x_expand: true, ...VERTICAL});
    caja.add_child(etiqueta(nombre, 'rd-dato-nombre'));
    caja.add_child(etiqueta(valor, `rd-dato-valor ${claseValor}`));
    return caja;
}

function fila(...hijos) {
    const caja = new St.BoxLayout({style_class: 'rd-fila'});
    hijos.forEach(h => caja.add_child(h));
    return caja;
}

export function crearBoton(texto, alPulsar, {icono = null, principal = false, descripcion = texto} = {}) {
    const contenido = new St.BoxLayout({style_class: 'rd-boton-caja', x_align: Clutter.ActorAlign.CENTER});
    if (icono)
        contenido.add_child(new St.Icon({icon_name: icono, icon_size: 16}));
    contenido.add_child(etiqueta(texto, ''));
    const b = new St.Button({child: contenido, can_focus: true, accessible_name: descripcion, x_expand: true,
        style_class: principal ? 'rd-boton rd-boton-principal' : 'rd-boton'});
    b.connect('clicked', alPulsar);
    return b;
}

/**
 * @param e     enlace actual (muestras.leerEnlace)
 * @param vivo  {router, internet, retrasos[]} del muestreo cada pocos segundos
 * @param hist  {filas[], midiendo, aviso} del registro de velocidad
 * @param acc   {medir, abrir, ajustes}
 */
export function crearVista(e, vivo, hist, acc) {
    const fondo = new St.BoxLayout({style_class: 'rd-fondo', ...VERTICAL});
    const senal = calidadSenal(e.senal);

    // Encabezado: red, banda y canal, señal.
    const arriba = new St.BoxLayout({style_class: 'rd-encabezado'});
    arriba.add_child(new St.Icon({icon_name: senal.icono, icon_size: 32, style_class: `rd-icono rd-nivel-${senal.nivel}`}));
    const textos = new St.BoxLayout({x_expand: true, ...VERTICAL});
    textos.add_child(etiqueta(e.red, 'rd-red'));
    textos.add_child(etiqueta(`${e.banda ?? '?'} · canal ${e.canal ?? '?'} · ${e.senal ?? '?'} dBm (${senal.texto})`, 'rd-sub'));
    arriba.add_child(textos);
    fondo.add_child(arriba);

    // En vivo.
    const enVivo = tarjeta('En vivo · últimos 5 minutos');
    enVivo.add_child(fila(
        dato('Al router', ms(vivo.router)),
        dato('A internet', ms(vivo.internet), calidadRetraso(vivo.internet)),
        dato('Enlace wifi', e.enlaceBajada ? `${Math.round(e.enlaceBajada)} Mb/s` : '—')));
    enVivo.add_child(crearLineaRetraso(vivo.retrasos));
    fondo.add_child(enVivo);

    // Historial de velocidad.
    const velocidad = tarjeta('Velocidad · registro de cada hora');
    const ultima = hist.filas.at(-1);
    if (ultima) {
        velocidad.add_child(fila(
            dato('Bajada', mbps(ultima.bajada), 'rd-azul'),
            dato('Subida', mbps(ultima.subida)),
            dato('Medido', ultima.fecha.slice(11) || '—')));
        const bajadas = hist.filas.map(f => f.bajada).filter(v => v !== null);
        if (bajadas.length > 1) {
            const prom = bajadas.reduce((a, b) => a + b, 0) / bajadas.length;
            velocidad.add_child(crearBarrasVelocidad(hist.filas.map(f => f.bajada)));
            velocidad.add_child(etiqueta(`${bajadas.length} mediciones · promedio ${prom.toFixed(1)} · `
                + `mín ${Math.min(...bajadas).toFixed(1)} · máx ${Math.max(...bajadas).toFixed(1)} Mb/s`, 'rd-nota'));
        }
    } else {
        velocidad.add_child(etiqueta('Aún no hay mediciones. Se mide sola cada hora, o mídela ahora.', 'rd-nota'));
    }
    if (hist.aviso) {
        const aviso = etiqueta(hist.aviso, 'rd-nota rd-aviso');
        aviso.clutter_text.line_wrap = true;
        velocidad.add_child(aviso);
    }
    const botones = new St.BoxLayout({style_class: 'rd-botones'});
    botones.add_child(crearBoton(hist.midiendo ? 'Midiendo… (20 s)' : 'Medir ahora', acc.medir,
        {icono: 'network-transmit-receive-symbolic', principal: true}));
    botones.add_child(crearBoton('Abrir registro', acc.abrir, {icono: 'x-office-spreadsheet-symbolic'}));
    velocidad.add_child(botones);
    if (hist.midiendo)
        botones.get_first_child().reactive = false;
    fondo.add_child(velocidad);
    return fondo;
}

function hueso(ancho, alto) {
    return new St.Widget({style_class: 'rd-hueso', width: ancho, height: alto});
}

export function crearCargando() {
    const fondo = new St.BoxLayout({style_class: 'rd-fondo', ...VERTICAL});
    const arriba = new St.BoxLayout({style_class: 'rd-encabezado'});
    arriba.add_child(hueso(32, 32));
    const textos = new St.BoxLayout({...VERTICAL, style: 'spacing: 6px;'});
    textos.add_child(hueso(150, 18));
    textos.add_child(hueso(230, 12));
    arriba.add_child(textos);
    fondo.add_child(arriba);
    for (const alto of [110, 140]) {
        const t = new St.BoxLayout({style_class: 'rd-tarjeta', ...VERTICAL});
        t.add_child(hueso(160, 10));
        t.add_child(hueso(320, alto - 30));
        fondo.add_child(t);
    }
    return fondo;
}

function pantallaMensaje(icono, titulo, detalle, boton) {
    const fondo = new St.BoxLayout({style_class: 'rd-fondo rd-centro', ...VERTICAL});
    fondo.add_child(new St.Icon({icon_name: icono, icon_size: 48, style_class: 'rd-icono-grande', x_align: Clutter.ActorAlign.CENTER}));
    fondo.add_child(etiqueta(titulo, 'rd-red', {x_align: Clutter.ActorAlign.CENTER}));
    const texto = etiqueta(detalle, 'rd-sub', {x_align: Clutter.ActorAlign.CENTER});
    texto.clutter_text.line_wrap = true;
    fondo.add_child(texto);
    fondo.add_child(boton);
    return fondo;
}

export function crearSinWifi(alAbrirAjustes) {
    return pantallaMensaje('network-wireless-offline-symbolic', 'No estás en un wifi',
        'Conéctate a una red para ver la señal, el retraso y la velocidad.',
        crearBoton('Abrir ajustes de wifi', alAbrirAjustes, {icono: 'emblem-system-symbolic', principal: true}));
}

export function crearError(mensaje, alReintentar) {
    return pantallaMensaje('dialog-warning-symbolic', 'No pude leer el wifi', mensaje,
        crearBoton('Reintentar', alReintentar, {icono: 'view-refresh-symbolic', principal: true}));
}
