# Red

Tu wifi en la barra de arriba de GNOME: ícono de señal y **retraso a internet en vivo** con color
(verde < 50 ms, ámbar < 100 ms, rojo más lento o sin internet).

<img src="capturas/barra.png" alt="Red en la barra: ícono de wifi y 26 ms en verde" width="200" height="68">

Al hacer clic:

- **La conexión:** red, banda (2.4 / 5 GHz), canal, señal en dBm y qué tan buena es.
- **En vivo:** retraso al router y a internet, velocidad del enlace wifi y una gráfica de los últimos 5 minutos.
- **Velocidad:** registro de cada hora (bajada y subida) con barras, promedio, mínimo y máximo.
  Botones para **medir ahora** y **abrir el registro**.
- **Aviso** cuando la laptop se cambia sola a otra red.

<img src="capturas/menu.png" alt="Menú de Red: conexión, retraso en vivo y registro de velocidad" width="390" height="485">

<sub>Capturas con una red y datos de ejemplo.</sub>

## Para qué sirve el registro

El script `medir-red` corre cada hora (timer de systemd) y guarda en `~/medicion-red.csv`:
fecha, red, banda, canal, señal, retraso al router, retraso a internet, pérdida, bajada y subida.

```bash
medir-red             # mide una vez (unos 20 s, baja 10 MB y sube 5 MB)
medir-red --ver       # las últimas 40 mediciones en tabla
medir-red --resumen   # promedio por día
```

Con unos días de datos sabes si el límite es tu wifi (retraso al router alto, señal débil) o tu plan de
internet (router rápido, pero la bajada nunca pasa de cierto número). No mide con datos móviles (conexión medida).

## Instalar

```bash
./install.sh          # extensión + medidor cada hora, sin sudo
./install.sh --quitar # quita todo; tu registro ~/medicion-red.csv se queda
```

Después cierra sesión y vuelve a entrar. Usa `nmcli`, `iw`, `ip`, `ping` y `curl`, que ya vienen en casi
cualquier Linux. La velocidad se mide contra `speed.cloudflare.com`. GNOME 48 a 51.

## Licencia

MIT
