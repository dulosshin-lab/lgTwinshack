#!/bin/bash
# 더블클릭하면 서버가 뜨고 브라우저가 열립니다. 창을 닫거나 Ctrl+C 를 누르면 종료됩니다.
cd "$(dirname "$0")" || exit 1

PY=$(command -v python3 || command -v python)
if [ -z "$PY" ]; then
  echo "Python 3 이 필요합니다. https://www.python.org 에서 설치한 뒤 다시 실행하세요."
  read -r -p "엔터를 누르면 닫힙니다."
  exit 1
fi

if ! "$PY" -c "import openpyxl" 2>/dev/null; then
  echo "엑셀을 읽는 라이브러리(openpyxl)를 설치합니다…"
  "$PY" -m pip install --quiet openpyxl || {
    echo "설치에 실패했습니다. 터미널에서 'pip3 install openpyxl' 을 실행해 주세요."
    read -r -p "엔터를 누르면 닫힙니다."
    exit 1
  }
fi

"$PY" server/app.py
