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
# PACZKA_BEZ_APKI=1 (bez skrótu w Aplikacjach), PACZKA_NIE_OTWIERAJ=1 (nie uruchamiaj na końcu),
# PACZKA_JEZYK=pl albo en (język komunikatów; domyślnie polski, jeśli Mac zna polski, inaczej angielski).

set -euo pipefail

REPO="yoobzz/paczka"
BRANCH="main"
NEED_GB=6
STEP="start"

# >>> jezyk
# Polski, gdy jest na liście języków Maca (także na drugim miejscu). „en-PL” to angielski.
if [[ -z "${PACZKA_JEZYK:-}" ]]; then
  languages="$(defaults read -g AppleLanguages 2>/dev/null || true)"$'\n'"${LANG:-}"
  if grep -qiE '^[[:space:]]*"?pl([^a-z]|$)' <<<"$languages"; then
    PACZKA_JEZYK=pl
  else
    PACZKA_JEZYK=en
  fi
fi
export PACZKA_JEZYK
# <<< jezyk

# >>> zajeta
# Czy PACZKA właśnie robi paczkę. Bez potoku: przy pipefail „grep -q” potrafi skłamać.
busy() {
  local jobs running='"state":"(pracuje|w kolejce)"'
  jobs="$(curl -s --max-time 5 "http://127.0.0.1:${PACZKA_PORT:-8960}/api/zadania" 2>/dev/null || true)"
  [[ "$jobs" =~ $running ]]
}
# <<< zajeta

# >>> programy
# Skrót „Paczka” nie zna PATH z Terminala (np. node z nvm), więc liczy się tylko to, co znajdzie on.
app_sees() { (PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin; command -v "$1" >/dev/null 2>&1); }
# <<< programy

# Czy działający serwer jest z tego folderu (a nie z innej kopii PACZKI).
server_here() {
  local pid folder
  pid="$(lsof -tiTCP:"${PACZKA_PORT:-8960}" -sTCP:LISTEN 2>/dev/null | head -1 || true)"
  [[ -n "$pid" ]] || return 1
  folder="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' || true)"
  [[ -n "$folder" && "$folder" == "$(cd "$DIR" 2>/dev/null && pwd -P)" ]]
}

# Każdy komunikat ma dwie wersje: polską i angielską.
t()     { if [[ "$PACZKA_JEZYK" == "en" ]]; then printf '%s' "$2"; else printf '%s' "$1"; fi; }
say()   { printf '\n\033[1m%s\033[0m\n' "$(t "$1" "$2")"; }
info()  { printf '  %s\n' "$(t "$1" "$2")"; }
error() { printf '%s\n' "$(t "$1" "$2")" >&2; }
step()  { STEP="$(t "$1" "$2")"; }

fail() {
  printf '\n\033[1;31m%s\033[0m\n' "$(t "Coś poszło nie tak (krok: $STEP)." "Something went wrong (step: $STEP).")" >&2
  error "Zrób zrzut ekranu tego okna i wyślij go osobie, która dała Ci PACZKĘ, albo załóż zgłoszenie:" \
        "Take a screenshot of this window and open an issue:"
  printf 'https://github.com/%s/issues\n' "$REPO" >&2
  error "Możesz też po prostu uruchomić tę samą komendę jeszcze raz." \
        "You can also just run the same command again."
}
trap fail ERR

# --- 0. Czy to dobry komputer -------------------------------------------------
step "sprawdzanie komputera" "checking this computer"
if [[ "$(uname -s)" != "Darwin" ]]; then
  error "PACZKA działa tylko na Macu." "paczka only runs on a Mac."
  exit 1
fi
if [[ "$(uname -m)" != "arm64" ]]; then
  error "PACZKA potrzebuje Maca z procesorem Apple (M1, M2, M3, M4, M5). Ten Mac ma procesor Intel." \
        "paczka needs a Mac with Apple silicon (M1, M2, M3, M4, M5). This Mac has an Intel processor."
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
  error "Za mało miejsca na dysku: wolne ${free_gb} GB, potrzeba co najmniej ${NEED_GB} GB." \
        "Not enough disk space: ${free_gb} GB free, at least ${NEED_GB} GB needed."
  error "Zwolnij trochę miejsca i uruchom komendę jeszcze raz." "Free up some space and run the command again."
  exit 1
fi

# Podmiana plików w trakcie robienia paczki popsułaby otwartą stronę.
if server_here && busy; then
  error "PACZKA właśnie robi paczkę. Poczekaj, aż skończy, i uruchom to jeszcze raz." \
        "paczka is making a pack right now. Wait until it’s done, then run this again."
  exit 1
fi

say "PACZKA: instalacja do folderu $DIR" "Installing paczka into $DIR"
info "Potrwa to od 10 do 30 minut (pobiera ok. 3 GB). Nie zamykaj tego okna." \
     "This takes 10 to 30 minutes and downloads about 3 GB. Keep this window open."

# --- 1. Homebrew --------------------------------------------------------------
step "Homebrew" "Homebrew"
say "[1/6] Homebrew (instalator programów)" "[1/6] Homebrew (installs the helper programs)"
if ! command -v brew >/dev/null 2>&1; then
  if [[ -x /opt/homebrew/bin/brew ]]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  else
    info "Instaluję Homebrew. Za chwilę Mac zapyta o hasło: to hasło, którym logujesz się do Maca." \
         "Installing Homebrew. Your Mac will ask for a password: it’s the one you use to log in to this Mac."
    info "Podczas wpisywania hasła NIC się nie wyświetla, nawet kropki. To normalne: wpisz i naciśnij Enter." \
         "NOTHING shows up while you type it, not even dots. That’s normal: type it and press Enter."
    info "Jeśli pojawi się „Press RETURN/ENTER to continue”, naciśnij Enter." \
         "If you see “Press RETURN/ENTER to continue”, press Enter."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    eval "$(/opt/homebrew/bin/brew shellenv)"
  fi
fi
# Żeby Terminal znał brew także po zamknięciu okna.
if ! grep -qs 'brew shellenv' "$HOME/.zprofile"; then
  echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> "$HOME/.zprofile"
fi
info "Homebrew jest." "Homebrew is ready."

# --- 2. ffmpeg, node, uv --------------------------------------------------------
step "ffmpeg, node, uv" "ffmpeg, node, uv"
say "[2/6] Programy pomocnicze: ffmpeg (dźwięk), node (YouTube), uv (Python)" \
    "[2/6] Helper programs: ffmpeg (audio), node (YouTube), uv (Python)"
for tool in ffmpeg node uv; do
  if app_sees "$tool"; then
    info "$tool jest." "$tool is ready."
  else
    info "Instaluję $tool..." "Installing $tool..."
    brew install "$tool"
  fi
done

# --- 3. Kod PACZKI ----------------------------------------------------------------
step "pobieranie PACZKI" "downloading paczka"
say "[3/6] Kod PACZKI" "[3/6] The paczka code"
if [[ "$DIR" == "$HERE" ]]; then
  info "Używam folderu, z którego uruchomiono instalator." "Using the folder this installer is in."
elif [[ -d "$DIR/.git" ]]; then
  info "Aktualizuję istniejącą kopię (git)." "Updating the existing copy (git)."
  git -C "$DIR" pull --ff-only
else
  mkdir -p "$DIR"
  curl -fsSL "https://github.com/$REPO/archive/refs/heads/$BRANCH.tar.gz" \
    | tar -xz --strip-components=1 -C "$DIR"
  info "Pobrane." "Downloaded."
fi
cd "$DIR"
chmod +x start.sh aktualizuj.sh zainstaluj.sh narzedzia/restart.sh 2>/dev/null || true

# --- 4. Python i biblioteki -------------------------------------------------------
step "Python i biblioteki" "Python and libraries"
say "[4/6] Python 3.12 i biblioteki (ok. 1 GB, najdłuższy krok)" \
    "[4/6] Python 3.12 and libraries (about 1 GB, the longest step)"
if [[ ! -x .venv/bin/python ]]; then
  uv venv --python 3.12 .venv
fi
uv pip install --python .venv/bin/python -r requirements.txt \
  --upgrade-package yt-dlp --upgrade-package yt-dlp-ejs
info "Biblioteki są." "Libraries are ready."

# --- 5. Modele ----------------------------------------------------------------------
step "modele" "models"
say "[5/6] Modele do rozdzielania utworu na ścieżki (ok. 1,3 GB)" \
    "[5/6] Models that split a song into stems (about 1.3 GB)"
.venv/bin/python narzedzia/pobierz_modele.py

# --- 6. Skrót w Aplikacjach ---------------------------------------------------------
step "skrót w Aplikacjach" "app shortcut"
say "[6/6] Skrót „Paczka” w Aplikacjach" "[6/6] The “Paczka” app shortcut"
if [[ "${PACZKA_BEZ_APKI:-0}" == "1" ]]; then
  info "Pominięte (PACZKA_BEZ_APKI=1)." "Skipped (PACZKA_BEZ_APKI=1)."
else
  APP="$HOME/Applications/Paczka.app"
  mkdir -p "$HOME/Applications"
  rm -rf "$APP"
  osacompile -o "$APP" -e "do shell script quoted form of \"$DIR/start.sh\" & \" > /dev/null 2>&1 &\""
  info "Gotowe: $APP (znajdziesz go też przez Cmd+Spacja „Paczka”)." \
       "Done: $APP (or press Cmd+Space and type Paczka)."
fi

# --- Sprawdzenie --------------------------------------------------------------------
step "sprawdzenie" "final check"
.venv/bin/python -c "import torch, librosa, audio_separator, fastapi, uvicorn" 2>/dev/null
ffmpeg -version >/dev/null
node --version >/dev/null
for tool in ffmpeg node uv; do app_sees "$tool"; done

# Działający serwer pamięta stary kod, więc po instalacji trzeba go uruchomić od nowa.
step "ponowne uruchomienie" "restart"
if server_here; then
  if busy; then
    info "Robi się paczka, więc działa jeszcze stara wersja. Gdy skończy, uruchom tę komendę ponownie." \
         "A pack is being made, so the old version is still running. Run this command again when it’s done."
  else
    ./narzedzia/restart.sh
  fi
fi

trap - ERR
say "Zainstalowane." "Installed."
info "Uruchamianie: otwórz aplikację „Paczka” (Cmd+Spacja, wpisz Paczka, Enter)." \
     "To start it, open the “Paczka” app (press Cmd+Space, type Paczka, press Enter)."
info "Okno PACZKI otwiera się w przeglądarce. Gotowe paczki trafiają do Pobrane > Sample packi." \
     "paczka opens in your browser. Finished packs go to Downloads > Sample packi."
if [[ "${PACZKA_NIE_OTWIERAJ:-0}" != "1" ]]; then
  info "Otwieram PACZKĘ..." "Opening paczka..."
  ./start.sh
fi
