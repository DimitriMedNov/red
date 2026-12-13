// Gráficas pequeñas dibujadas con Cairo: una línea para el retraso en vivo y barras para la velocidad
// de cada medición. Los colores son los mismos de stylesheet.css (verde/ámbar/rojo/azul), escritos en
// RGB porque Cairo no lee el CSS.

import St from 'gi://St';

const VERDE = [0.30, 0.82, 0.48];
const AMBAR = [0.98, 0.75, 0.25];
const ROJO = [0.97, 0.42, 0.40];
const AZUL = [0.40, 0.68, 1.00];
const GUIA = [1, 1, 1, 0.10];

function colorRetraso(ms) {
    if (ms === null)
        return ROJO;
    return ms < 50 ? VERDE : ms < 100 ? AMBAR : ROJO;
}

/** Línea del retraso a internet (ms). Los huecos (null = no contestó) se marcan en rojo abajo. */
export function crearLineaRetraso(valores, {ancho = 320, alto = 56} = {}) {
    const area = new St.DrawingArea({width: ancho, height: alto, style_class: 'rd-grafica'});
    area.connect('repaint', () => {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const buenos = valores.filter(v => v !== null);
        const tope = Math.max(100, ...buenos) * 1.1;
        const x = i => (valores.length < 2 ? w : (i / (valores.length - 1)) * w);
        const y = v => h - 2 - (v / tope) * (h - 4);

        // Guía en 50 ms: debajo de esta línea es un retraso bueno.
        cr.setSourceRGBA(...GUIA);
        cr.setLineWidth(1);
        cr.moveTo(0, y(50));
        cr.lineTo(w, y(50));
        cr.stroke();

        cr.setLineWidth(2);
        let previo = null;
        valores.forEach((v, i) => {
            if (v === null) {
                cr.setSourceRGBA(...ROJO, 1);
                cr.rectangle(x(i) - 1.5, h - 4, 3, 4);
                cr.fill();
                previo = null;
                return;
            }
            if (previo !== null) {
                cr.setSourceRGBA(...colorRetraso(v), 1);
                cr.moveTo(x(i - 1), y(previo));
                cr.lineTo(x(i), y(v));
                cr.stroke();
            }
            previo = v;
        });
        cr.$dispose();
    });
    return area;
}

/** Barras de bajada (Mb/s) por medición; la más nueva a la derecha. */
export function crearBarrasVelocidad(valores, {ancho = 320, alto = 64} = {}) {
    const area = new St.DrawingArea({width: ancho, height: alto, style_class: 'rd-grafica'});
    area.connect('repaint', () => {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const tope = Math.max(10, ...valores.map(v => v ?? 0)) * 1.1;
        const paso = w / Math.max(valores.length, 1);
        const grosor = Math.max(2, paso * 0.7);
        valores.forEach((v, i) => {
            const altura = v ? Math.max(2, (v / tope) * (h - 2)) : 3;
            cr.setSourceRGBA(...(v ? AZUL : ROJO), i === valores.length - 1 ? 1 : 0.65);
            cr.rectangle(i * paso + (paso - grosor) / 2, h - altura, grosor, altura);
            cr.fill();
        });
        cr.$dispose();
    });
    return area;
}
