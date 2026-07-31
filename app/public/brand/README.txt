브랜드 자산 폴더 — LG CI
========================

출처: https://www.lg.co.kr/about/ci/element


넣을 파일
---------

  lg-ci-lockup.jpg      심벌마크 + 로고타이프가 조합된 공식 시그니처

  두 화면이 같은 파일을 씁니다.
    · 편성 앱   brand/lg-ci-lockup.jpg       86 x 38 로 그립니다
    · 신청 포털 ../brand/lg-ci-lockup.jpg     가로 74 로 그립니다

  종횡비는 CSS 가 고정합니다(object-contain). 원본 비율이 달라도 찌그러지지 않고
  안쪽에 맞춰 들어갑니다. 다만 원본 자체를 늘리거나 잘라서 넣지 마세요.


지켜야 할 것
------------

1. 로고는 심벌마크와 로고타이프가 조합된 형태이며
   어떠한 경우에도 변형이나 재조합이 불가합니다.
   그래서 이 프로젝트는 로고를 코드로 그리지 않습니다 (SVG·CSS 재현 금지).
   파일이 없으면 마크 자리를 접고 제품명만 세웁니다 — 비슷한 것을 그려 넣지 않습니다.

2. Clear Space
   "LOGO 는 반드시 공간규정에 따른 충분한 Clear Space 를 확보해야 합니다."
   공식 페이지가 수치를 주지 않아, 시그니처 높이의 절반(19px)을 사방 최소 여백으로 잡았습니다.
   (PortalShell.tsx 의 px-[19px] · 포털 styles.css 의 .brand-mark padding)

3. 지정색 — 코드에 이미 반영되어 있습니다

     LG Red    Pantone +207C   CMYK C0 M100 Y62 K22   RGB 165 0 52     #a50034
     LG Gray                   CMYK C0 M0   Y0  K70   RGB 107 107 107  #6b6b6b

     편성 앱    src/index.css             --color-lg-red / --color-lg-gray
     신청 포털  public/portal/styles.css  --accent / --ink-muted


왜 저장소에 안 넣나
-------------------

공개 저장소라 브랜드 자산은 커밋하지 않습니다.
배포할 때 이 폴더에 파일을 넣고 함께 올리세요 (dist/brand/ 로 그대로 복사됩니다).

없어도 앱은 그대로 동작합니다. 로고 자리만 접히고 제품명이 왼쪽으로 붙습니다.
