#!/usr/bin/env bash
# Instala Red en tu usuario (sin sudo): la extensión de la barra y el medidor que corre cada hora.
# Uso: ./install.sh   |   ./install.sh --quitar   (tu registro ~/medicion-red.csv no se borra)
set -euo pipefail
cd "$(dirname "$0")"

UUID="red@dimitrimednov.github.io"
EXT="$HOME/.local/share/gnome-shell/extensions/$UUID"
BIN="$HOME/.local/bin"
UNIDADES="$HOME/.config/systemd/user"

if [ "${1:-}" = "--quitar" ]; then
  gnome-extensions disable "$UUID" 2>/dev/null || true
  systemctl --user disable --now medir-red.timer 2>/dev/null || true
  rm -rf "$EXT" "$BIN/medir-red" "$UNIDADES/medir-red.service" "$UNIDADES/medir-red.timer"
  systemctl --user daemon-reload
  echo "Red quitada. Tu registro sigue en ~/medicion-red.csv."
  exit 0
fi

for programa in nmcli iw ip ping curl; do
  command -v "$programa" >/dev/null || { echo "Falta '$programa'. Instálalo y vuelve a correr esto."; exit 1; }
done

# Si GNOME aún no conoce la extensión (recién copiada), "enable" falla: se agrega a mano a la lista
# de extensiones activas para que cargue al volver a entrar.
activar() {
  gnome-extensions enable "$UUID" 2>/dev/null && return
  python3 - "$UUID" <<'PY'
import ast, subprocess, sys
lista = ast.literal_eval(subprocess.check_output(["gsettings", "get", "org.gnome.shell", "enabled-extensions"], text=True).replace("@as ", ""))
if sys.argv[1] not in lista:
    subprocess.check_call(["gsettings", "set", "org.gnome.shell", "enabled-extensions", str(lista + [sys.argv[1]])])
PY
}

mkdir -p "$EXT" "$BIN" "$UNIDADES"
cp extension/*.js extension/metadata.json extension/stylesheet.css "$EXT/"
install -m 755 medidor/medir-red "$BIN/medir-red"
cp medidor/medir-red.service medidor/medir-red.timer "$UNIDADES/"
systemctl --user daemon-reload
systemctl --user enable --now medir-red.timer
activar

echo "Red instalada. Cierra sesión y vuelve a entrar; sale en la barra de arriba junto al clima."
echo "El medidor ya corre cada hora. Para ver el registro: medir-red --ver   ·   por día: medir-red --resumen"
