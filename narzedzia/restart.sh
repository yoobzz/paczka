#!/bin/zsh
# Restart serwera PACZKI — ODMAWIA, gdy coś się liczy albo czeka w kolejce
# (restart zabija utwór, który user właśnie wrzucił). --sila pomija sprawdzenie.
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT=${PACZKA_PORT:-8960}
if [[ "$1" != "--sila" ]]; then
  busy=$(curl -s "http://127.0.0.1:$PORT/api/zadania" | /usr/bin/python3 -c \
    "import sys,json; print(sum(j['state'] in ('pracuje','w kolejce') for j in json.load(sys.stdin)))" 2>/dev/null)
  if [[ -n "$busy" && "$busy" != "0" ]]; then
    echo "NIE restartuję: $busy zadań w toku. Poczekaj, aż się skończą." >&2
    exit 1
  fi
fi
lsof -tiTCP:$PORT -sTCP:LISTEN | xargs kill 2>/dev/null
sleep 1
mkdir -p robocze
PACZKA_PORT=$PORT nohup .venv/bin/python serwer.py >> robocze/serwer.log 2>&1 &
for i in {1..60}; do
  sleep 0.5
  curl -s -o /dev/null "http://127.0.0.1:$PORT/" && echo "PACZKA działa" && exit 0
done
echo "PACZKA nie wstała, zobacz robocze/serwer.log" >&2
exit 1
