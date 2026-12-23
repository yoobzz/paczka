#!/bin/bash
# Aktualizuje PACZKĘ: nowy kod z GitHuba, najnowszy yt-dlp (gdy YouTube przestaje działać),
# potem restart serwera. Twoje paczki i zapisane utwory zostają.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if [[ -d .git ]]; then
  git pull --ff-only
else
  curl -fsSL "https://github.com/yoobzz/paczka/archive/refs/heads/main.tar.gz" \
    | tar -xz --strip-components=1 -C .
fi
chmod +x zainstaluj.sh start.sh aktualizuj.sh narzedzia/restart.sh
PACZKA_NIE_OTWIERAJ=1 ./zainstaluj.sh
if lsof -iTCP:"${PACZKA_PORT:-8960}" -sTCP:LISTEN >/dev/null 2>&1; then
  ./narzedzia/restart.sh || {
    echo "Serwer zostaje na starej wersji, dopóki coś się liczy. Uruchom aktualizuj.sh później."
    echo "The server stays on the old version while a pack is being made. Run aktualizuj.sh again later."
    exit 1
  }
fi
echo "PACZKA zaktualizowana. / paczka is up to date."
