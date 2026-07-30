#!/bin/zsh
set -eu

APP_DIR="${0:A:h}"
PORT=""

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3가 필요합니다. macOS에 Python 3를 설치한 뒤 다시 실행해 주세요."
  read "?Enter를 누르면 닫힙니다."
  exit 1
fi

for candidate_port in {8877..8897}; do
  if ! lsof -nP -iTCP:"$candidate_port" -sTCP:LISTEN >/dev/null 2>&1; then
    PORT="$candidate_port"
    break
  fi
done

if [[ -z "$PORT" ]]; then
  echo "사용 가능한 로컬 포트(8877~8897)가 없습니다."
  read "?Enter를 누르면 닫힙니다."
  exit 1
fi

cd "$APP_DIR"
python3 -m http.server "$PORT" --bind 127.0.0.1 &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

for _ in {1..20}; do
  if curl -fsS "http://127.0.0.1:$PORT/index.html" >/dev/null 2>&1; then
    break
  fi
  sleep 0.1
done

open "http://127.0.0.1:$PORT/index.html"

echo ""
echo "지원자 면접 신청 포털을 열었습니다: http://127.0.0.1:$PORT/index.html"
echo "이 터미널 창을 닫으면 데모 서버도 종료됩니다."
echo ""

wait "$SERVER_PID"
