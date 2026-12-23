#!/bin/zsh
# Uruchamia PACZKĘ (jeśli jeszcze nie działa) i otwiera ją w przeglądarce.
cd "$(dirname "$0")"
# Skrót z Aplikacji startuje z ubogą ścieżką: dokładamy Homebrew (ffmpeg, node).
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT=${PACZKA_PORT:-8960}

alert() {
  osascript -e "display alert \"PACZKA\" message \"$1\"" >/dev/null 2>&1 || echo "$1" >&2
}

if [[ ! -x .venv/bin/python ]]; then
  alert "PACZKA nie jest jeszcze zainstalowana. Uruchom w Terminalu / paczka isn’t installed yet. Run this in Terminal: $PWD/zainstaluj.sh"
  exit 1
fi

if ! lsof -iTCP:$PORT -sTCP:LISTEN -P -n >/dev/null 2>&1; then
  mkdir -p robocze
  PACZKA_PORT=$PORT nohup .venv/bin/python serwer.py >> robocze/serwer.log 2>&1 &
  for i in {1..80}; do
    sleep 0.25
    curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break
  done
  if ! curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then
    alert "PACZKA nie wystartowała. Szczegóły są w pliku / paczka didn’t start. Details are in: $PWD/robocze/serwer.log"
    exit 1
  fi
fi
open "http://127.0.0.1:$PORT/"
