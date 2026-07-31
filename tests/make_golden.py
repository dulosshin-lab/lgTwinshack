# -*- coding: utf-8 -*-
"""골든 기준값 생성 — TS 파이프라인이 Python 원본과 같은 결과를 내는지 대조할 정답지.

    python tests/make_golden.py

만드는 것:
    tests/golden/payload.json   build() 전체 출력 (parsed_at 제외)
    tests/golden/parse.json     파일별 면접관 컬럼·명단 (data/ + data/demo-archive/)

이 두 파일이 app 의 골든 테스트가 읽는 정답지다.
data/ 의 엑셀을 바꾸면 여기를 다시 돌리고, 왜 값이 바뀌었는지 확인한 뒤 커밋한다.

⚠ 이 스크립트는 legacy-server/ 의 원본 파서를 부른다. 그것이 정답지의 근거이기 때문이다.
   원본을 지우면 이 대조를 더 이상 할 수 없다.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'legacy-server'))

from build_apps import _find, _nfc, _read_master, build   # noqa: E402
from parse_val import KEY, parse_team                     # noqa: E402

DATA = os.path.join(ROOT, 'data')
OUT = os.path.join(HERE, 'golden')


def write(name, obj):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    # encoding 을 명시하지 않으면 Windows 가 cp949 로 쓴다 — Node 가 UTF-8 로 읽어 깨진다
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1, sort_keys=True)
    return path


def payload():
    res = build(DATA)
    res['meta'].pop('parsed_at', None)          # 실행 시각이라 대조 대상이 아니다
    m = res['meta']
    print(f"  요청 {m['requests_total']}건 → 매칭 {m['requests_matched']}건 · "
          f"대상 {len(res['apps'])}명 · 제외 {len(res['excluded'])}명 · 파일 {m['files']}개")
    return write('payload.json', res)


def parse():
    master, known, mhr = _read_master(os.path.join(DATA, '취합파일.xlsx'))
    out = {'master': {'header_row': mhr, 'columns': sorted(known), 'rows': len(master)}, 'teams': {}}
    for d in ('data', 'data/demo-archive'):
        folder = os.path.join(ROOT, d)
        if not os.path.isdir(folder):
            continue
        for p in _find(folder, r'희망지원자_.+\.xlsx'):
            base = _nfc(os.path.basename(p))
            parsed, warn = parse_team(p, known)
            out['teams'][f'{d}/{base}'] = {
                'header_row': parsed['header_row'], 'icol': parsed['icol'],
                'iheader': parsed['iheader'], 'how': parsed['how'], 'cols': parsed['cols'],
                'n': len(parsed['rows']),
                'iv': {str(r[KEY]): r['면접관'] for r in parsed['rows']},   # 이식 정확성의 본체
                'warnings': warn,
            }
    print(f"  팀 파일 {len(out['teams'])}개 · 마스터 {out['master']['rows']}명")
    return write('parse.json', out)


if __name__ == '__main__':
    print('골든 기준값 생성')
    for path in (payload(), parse()):
        print(f"  → {os.path.relpath(path, ROOT)}  {os.path.getsize(path):,} bytes")
    print('\n이제 app 에서 대조한다:  cd app && npm test')
