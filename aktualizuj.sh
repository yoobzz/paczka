#!/bin/bash
# Aktualizuje PACZKĘ: nowy kod z GitHuba, najnowszy yt-dlp (gdy YouTube przestaje działać),
# potem restart serwera (robi go zainstaluj.sh). Twoje paczki i zapisane utwory zostają.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# >>> zajeta
# Czy PACZKA właśnie robi paczkę. Bez potoku: przy pipefail „grep -q” potrafi skłamać.
busy() {
  local jobs running='"state":"(pracuje|w kolejce)"'
  jobs="$(curl -s --max-time 5 "http://127.0.0.1:${PACZKA_PORT:-8960}/api/zadania" 2>/dev/null || true)"
  [[ "$jobs" =~ $running ]]
}
# <<< zajeta

if busy; then
  echo "PACZKA właśnie robi paczkę. Poczekaj, aż skończy, i uruchom aktualizację jeszcze raz." >&2
  echo "paczka is making a pack right now. Wait until it’s done, then run the update again." >&2
  exit 1
fi

if [[ -d .git ]]; then
  git pull --ff-only
else
  curl -fsSL "https://github.com/yoobzz/paczka/archive/refs/heads/main.tar.gz" \
    | tar -xz --strip-components=1 -C .
fi
chmod +x zainstaluj.sh start.sh aktualizuj.sh narzedzia/restart.sh
PACZKA_NIE_OTWIERAJ=1 ./zainstaluj.sh
echo "PACZKA zaktualizowana. / paczka is up to date."
