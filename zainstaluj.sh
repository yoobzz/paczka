#!/bin/bash
# PACZKA: instalacja wszystkiego jedną komendą (Mac z Apple Silicon: M1, M2, M3, M4, M5).
#
# Z internetu (wklej do Terminala):
#   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/yoobzz/paczka/main/zainstaluj.sh)"
# Z pobranego folderu:
#   ./zainstaluj.sh
#
# Co robi: Homebrew (jeśli brak) -> ffmpeg, node, uv -> Python 3.12 i biblioteki w .venv
# -> modele do rozdzielania (ok. 1,3 GB) -> skrót „Paczka” w Aplikacjach -> uruchamia.
# Można odpalać wiele razy: to, co już jest, zostaje pominięte.
#
# Zmienne (dla ciekawych): PACZKA_DIR (gdzie zainstalować, domyślnie ~/Paczka),
# PACZKA_BEZ_APKI=1 (bez skrótu w Aplikacjach), PACZKA_NIE_OTWIERAJ=1 (nie uruchamiaj na końcu).

set -euo pipefail

REPO="yoobzz/paczka"
BRANCH="main"
NEED_GB=6
STEP="start"

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
info() { printf '  %s\n' "$*"; }

fail() {
  printf '\n\033[1;31mCoś poszło nie tak (krok: %s).\033[0m\n' "$STEP" >&2
  printf 'Zrób zrzut ekranu tego okna i wyślij go osobie, która dała Ci PACZKĘ,\n' >&2
  printf 'albo załóż zgłoszenie: https://github.com/%s/issues\n' "$REPO" >&2
  printf 'Możesz też po prostu uruchomić tę samą komendę jeszcze raz.\n' >&2
}
trap fail ERR

# --- 0. Czy to dobry komputer -------------------------------------------------
STEP="sprawdzanie komputera"
if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "PACZKA działa tylko na Macu." >&2; exit 1
fi
if [[ "$(uname -m)" != "arm64" ]]; then
  echo "PACZKA potrzebuje Maca z procesorem Apple (M1, M2, M3, M4, M5). Ten Mac ma procesor Intel." >&2
  exit 1
fi

# Gdzie leży kod: obok tego skryptu (pobrany folder) albo w ~/Paczka (instalacja z internetu).
HERE=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [[ -n "$HERE" && -f "$HERE/serwer.py" ]]; then
  DIR="$HERE"
else
  DIR="${PACZKA_DIR:-$HOME/Paczka}"
fi

free_gb=$(df -g "$HOME" | awk 'NR==2 {print $4}')
if [[ "$free_gb" -lt "$NEED_GB" ]]; then
  echo "Za mało miejsca na dysku: wolne ${free_gb} GB, potrzeba co najmniej ${NEED_GB} GB." >&2
  echo "Zwolnij trochę miejsca i uruchom komendę jeszcze raz." >&2
  exit 1
fi

say "PACZKA: instalacja do folderu $DIR"
info "Potrwa to od 10 do 30 minut (pobiera ok. 3 GB). Nie zamykaj tego okna."

# --- 1. Homebrew --------------------------------------------------------------
STEP="Homebrew"
say "[1/6] Homebrew (instalator programów)"
if ! command -v brew >/dev/null 2>&1; then
  if [[ -x /opt/homebrew/bin/brew ]]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  else
    info "Instaluję Homebrew. Za chwilę Mac zapyta o hasło: to hasło, którym logujesz się do Maca."
    info "Podczas wpisywania hasła NIC się nie wyświetla, nawet kropki. To normalne: wpisz i naciśnij Enter."
    info "Jeśli pojawi się „Press RETURN/ENTER to continue”, naciśnij Enter."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    eval "$(/opt/homebrew/bin/brew shellenv)"
  fi
fi
# Żeby Terminal znał brew także po zamknięciu okna.
if ! grep -qs 'brew shellenv' "$HOME/.zprofile"; then
  echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> "$HOME/.zprofile"
fi
info "Homebrew jest."

# --- 2. ffmpeg, node, uv --------------------------------------------------------
STEP="ffmpeg, node, uv"
say "[2/6] Programy pomocnicze: ffmpeg (dźwięk), node (YouTube), uv (Python)"
for tool in ffmpeg node uv; do
  if command -v "$tool" >/dev/null 2>&1; then
    info "$tool jest."
  else
    info "Instaluję $tool..."
    brew install "$tool"
  fi
done

# --- 3. Kod PACZKI ----------------------------------------------------------------
STEP="pobieranie PACZKI"
say "[3/6] Kod PACZKI"
if [[ "$DIR" == "$HERE" ]]; then
  info "Używam folderu, z którego uruchomiono instalator."
elif [[ -d "$DIR/.git" ]]; then
  info "Aktualizuję istniejącą kopię (git)."
  git -C "$DIR" pull --ff-only
else
  mkdir -p "$DIR"
  curl -fsSL "https://github.com/$REPO/archive/refs/heads/$BRANCH.tar.gz" \
    | tar -xz --strip-components=1 -C "$DIR"
  info "Pobrane."
fi
cd "$DIR"
chmod +x start.sh aktualizuj.sh zainstaluj.sh narzedzia/restart.sh 2>/dev/null || true

# --- 4. Python i biblioteki -------------------------------------------------------
STEP="Python i biblioteki"
say "[4/6] Python 3.12 i biblioteki (ok. 1 GB, najdłuższy krok)"
if [[ ! -x .venv/bin/python ]]; then
  uv venv --python 3.12 .venv
fi
uv pip install --python .venv/bin/python -r requirements.txt \
  --upgrade-package yt-dlp --upgrade-package yt-dlp-ejs
info "Biblioteki są."

# --- 5. Modele ----------------------------------------------------------------------
STEP="modele"
say "[5/6] Modele do rozdzielania utworu na ścieżki (ok. 1,3 GB)"
.venv/bin/python narzedzia/pobierz_modele.py

# --- 6. Skrót w Aplikacjach ---------------------------------------------------------
STEP="skrót w Aplikacjach"
say "[6/6] Skrót „Paczka” w Aplikacjach"
if [[ "${PACZKA_BEZ_APKI:-0}" == "1" ]]; then
  info "Pominięte (PACZKA_BEZ_APKI=1)."
else
  APP="$HOME/Applications/Paczka.app"
  mkdir -p "$HOME/Applications"
  rm -rf "$APP"
  osacompile -o "$APP" -e "do shell script quoted form of \"$DIR/start.sh\" & \" > /dev/null 2>&1 &\""
  info "Gotowe: $APP (znajdziesz go też w Launchpadzie i przez Cmd+Spacja „Paczka”)."
fi

# --- Sprawdzenie --------------------------------------------------------------------
STEP="sprawdzenie"
.venv/bin/python -c "import torch, librosa, audio_separator, fastapi, uvicorn" 2>/dev/null
ffmpeg -version >/dev/null
node --version >/dev/null

trap - ERR
say "Zainstalowane."
info "Uruchamianie: otwórz aplikację „Paczka” (Cmd+Spacja, wpisz Paczka, Enter)."
info "Okno PACZKI otwiera się w przeglądarce. Gotowe paczki trafiają do Pobrane > Sample packi."
if [[ "${PACZKA_NIE_OTWIERAJ:-0}" != "1" ]]; then
  info "Otwieram PACZKĘ..."
  ./start.sh
fi
