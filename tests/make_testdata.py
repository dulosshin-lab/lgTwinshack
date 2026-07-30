# -*- coding: utf-8 -*-
"""테스트용 엑셀 생성기 — python3 tests/make_testdata.py [출력폴더] [인원]

실제 데이터를 건드리지 않고 편성 로직을 시험하기 위한 입력 한 세트를 만든다.
기본은 tests/sample_data/ 에 만들며, data/ 를 지정하면 앱이 바로 읽는다.

만드는 파일
  취합파일.xlsx                 지원자 마스터 (헤더 4행 = 표준)
  희망지원자_{팀}_re.xlsx        팀별 면접 요청 (지원자 번호 + 면접관)

학력은 최종학력_학교유형으로 정한다 — 과정1=학사 · 과정2=석사 · 과정3=박사.
이 매핑에 없는 값은 build_apps 가 "학력 구분 불명" 으로 대상에서 제외한다.
"""
import os
import sys

import openpyxl

STD = ['지원자 번호', '한글성명', '생년월일', '나이', '성별', '국적', '병역구분', '복무 종료일', '계급',
       '1지망_조직', '1지망_직무', '1지망_지역', 'R&D/N-R&D', '직무', '최종학력_학교유형', '최종학력_학교명',
       '최종학력_졸업구분', '최종학력_졸업일', '최종학력_주전공', '최종학력_환산학점', '최종학력_전공환산학점']

TEAMS = ['가온기술팀', '나래솔루션팀', '다솜생산팀', '라온품질팀']
COURSE = ['과정1'] * 7 + ['과정2'] * 2 + ['과정3']      # 학사 7 : 석사 2 : 박사 1 비율
MAJORS = ['가온전산학과', '나래재료공학과', '다솜기계공학과', '라온화학과', '마루산업공학과']
SURNAME = '가나다라마바사아자차'
GIVEN = ['하늘', '보름', '나래', '수리', '가온', '슬기', '한별', '도담', '미르', '아라']


def _sheet(path, header_row, cols, rows):
    """헤더를 header_row 행에 두고 그 아래로 데이터를 쓴다.
    파서는 '지원자 번호'가 있는 행 중 가장 아래를 헤더로 잡으므로 위쪽 여백은 무시된다."""
    wb = openpyxl.Workbook()
    ws = wb.active
    for i, name in enumerate(cols, start=1):
        ws.cell(header_row, i, name)
    for r, row in enumerate(rows, start=header_row + 1):
        for i, v in enumerate(row, start=1):
            ws.cell(r, i, v)
    wb.save(path)


def build(out_dir, n):
    os.makedirs(out_dir, exist_ok=True)

    master_rows = []
    people = []
    for i in range(n):
        aid = 9000001 + i
        name = SURNAME[i % len(SURNAME)] + GIVEN[(i // len(SURNAME)) % len(GIVEN)]
        course = COURSE[i % len(COURSE)]
        people.append({'id': aid, 'name': name, 'course': course})
        master_rows.append([
            aid, name, '1999-01-%02d' % (i % 28 + 1), 25 + i % 5, '성별A', '가온국',
            '이행완료', '2023-06-30', '등급3',
            '제1기술원', '직무%s' % 'ABC'[i % 3], '가상시 %s구' % '가나다'[i % 3], '구분R',
            'D%02d' % (i % 5 + 1), course, MAJORS[i % len(MAJORS)][:2] + '대학교',
            '상태1', '2026-02-20', MAJORS[i % len(MAJORS)], round(3.0 + (i % 12) * 0.1, 2),
            round(3.2 + (i % 9) * 0.1, 2),
        ])
    # 마스터 헤더는 표준이 4행이다. 다르면 build_apps 가 경고를 낸다.
    _sheet(os.path.join(out_dir, '취합파일.xlsx'), 4, STD, master_rows)

    # 팀별 요청 — 실제 회신본과 같은 모양으로 만든다: 헤더 4행 + 마스터 컬럼 전체 + 면접관.
    # 팀 파일이 마스터 컬럼을 안 들고 있으면 파서가 "표준 컬럼 누락" 경고를 쏟는다.
    by_id = {r[0]: r for r in master_rows}
    # 마지막 지원자는 어느 팀이든 면접관을 비워 "면접관 미매칭 → 대상 제외" 경로를 만든다
    blank_id = people[-1]['id']
    for t, team in enumerate(TEAMS):
        rows = []
        for i, p in enumerate(people):
            wants = (i % len(TEAMS) == t) or (i < 4 and t == (i + 1) % len(TEAMS))
            if not wants:
                continue
            iv = '' if p['id'] == blank_id else f'{team[:2]}면접{i % 3 + 1}'
            rows.append(list(by_id[p['id']]) + [iv])
        _sheet(os.path.join(out_dir, f'희망지원자_{team}_re.xlsx'), 4, STD + ['면접관'], rows)

    return out_dir, n, len(TEAMS)


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'sample_data')
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 30
    d, n, t = build(out, n)
    print(f'생성 완료 — {d}')
    print(f'  취합파일.xlsx  지원자 {n}명')
    for name in sorted(os.listdir(d)):
        if name.startswith('희망지원자'):
            print(f'  {name}')
    print(f'\n앱에 넣으려면: 화면에 끌어다 놓거나 data/ 에 복사하고 [재파싱]')
