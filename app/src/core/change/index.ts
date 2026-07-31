/* 변경 대응 — 확정 이후에 생기는 일을 "이미 통보한 사람은 안 움직이고 나머지만 다시" 로 처리한다.

   엔진(sched.js)은 손대지 않는다. 이 모듈이 정하는 것은 딱 둘이다:

     cfg.pinned  ← 무엇을 고정할 것인가   (pins.ts · bans.ts)
     apps        ← 누가 대상인가           (apply.ts · roster.ts)

   그리고 그 결과를 사람이 확인할 수 있게 견준다 (diff.ts). */
export * from './pins'
export * from './roster'
export * from './diff'
export * from './bans'
export * from './apply'
