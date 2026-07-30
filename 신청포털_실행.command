#!/bin/zsh
# 지원자 면접 신청 포털 (팀 신청 → HR 취합) 을 엽니다.
# 편성 대시보드는 옆의 실행.command 입니다. 둘은 각자 다른 포트로 따로 돕니다.
#
# 실제 기동 로직은 candidate-selection-demo/실행.command 하나에만 둔다 —
# 포트 탐색·정리(trap)를 두 곳에 복사하면 한쪽만 고쳐지는 날이 온다.
set -eu

TARGET="${0:A:h}/candidate-selection-demo/실행.command"

if [[ ! -f "$TARGET" ]]; then
  echo "신청 포털을 찾지 못했습니다: $TARGET"
  echo "candidate-selection-demo 폴더가 프로젝트 안에 있는지 확인해 주세요."
  read "?Enter를 누르면 닫힙니다."
  exit 1
fi

[[ -x "$TARGET" ]] || chmod +x "$TARGET"

exec "$TARGET"
