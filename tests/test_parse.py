# -*- coding: utf-8 -*-
"""파서·조인 검사 — 합성 엑셀을 만들어 돌린다. 실 데이터가 있으면 회귀 검사도 한다.
실행: python3 tests/test_parse.py
"""
import os
import shutil
import sys
import tempfile

import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'server'))

from build_apps import build  # noqa: E402

PASS = [0]


def t(name, fn):
    fn()
    PASS[0] += 1
    print('  ok  ' + name)


# 마스터 표준 컬럼 + 회신 파일이 덧붙이는 면접관 컬럼
MASTER_COLS = ['지원자 번호', '한글성명', '나이', '성별', '1지망_조직', '1지망_직무', '1지망_지역',
               '직무', '최종학력_학교유형', '최종학력_학교명', '최종학력_주전공', '최종학력_환산학점']


def _sheet(path, header, rows, header_row=4):
    """헤더가 4행에 있고 데이터가 5행부터인 실제 회신 파일 구조를 재현한다."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.cell(1, 1, '그룹헤더')
    for c, h in enumerate(header, 1):
        ws.cell(header_row, c, h)
    for r, row in enumerate(rows, header_row + 1):
        for c, v in enumerate(row, 1):
            ws.cell(r, c, v)
    wb.save(path)


def fixture(tmp, team_rows, extra_master_cols=()):
    """team_rows: {팀명: [(지원자번호, 면접관), ...]}"""
    cols = MASTER_COLS + list(extra_master_cols)
    ids = sorted({i for rows in team_rows.values() for i, _ in rows})
    mrows = []
    for n, i in enumerate(ids):
        base = [i, f'지원자{n}', 25 + n, '성별A', '제1기술원', 'D01', '새봄구', 'D01',
                '과정1', '가온대학교', '미르지능학과', 3.5]
        mrows.append(base + [f'추가값{n}' for _ in extra_master_cols])
    _sheet(os.path.join(tmp, '취합파일.xlsx'), cols, mrows)
    for team, rows in team_rows.items():
        _sheet(os.path.join(tmp, f'희망지원자_{team}_re.xlsx'),
               ['지원자 번호', '한글성명', '면접관'],
               [[i, '이름', iv] for i, iv in rows])


print('\nattrs 보존')


def _attrs():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접'), (2, '박면접')]},
                extra_master_cols=['비표준_컬럼1', '비표준_컬럼2'])
        res = build(tmp)
        assert len(res['apps']) == 2, res['apps']
        attrs = res['apps'][0]['attrs']
        for col in MASTER_COLS + ['비표준_컬럼1', '비표준_컬럼2']:
            assert col in attrs, f'{col} 누락 — attrs {sorted(attrs)}'
        assert attrs['최종학력_주전공'] == '미르지능학과'


t('마스터 엑셀 전 컬럼이 attrs 에 담긴다 (표준 밖 컬럼 포함)', _attrs)


def _attrs_not_engine():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')]})
        app = build(tmp)['apps'][0]
        # 엔진이 읽는 필드는 5개뿐 — attrs·iv 는 화면 전용(D-2)
        assert set(app) == {'id', 'name', 'edu', 'teams', 'interviewers', 'iv', 'attrs',
                            'dropped_teams'}
        assert app['edu'] == '학사' and app['teams'] == ['A팀'] and app['interviewers'] == ['김면접']
        # iv 는 (팀, 면접관) 짝을 살린다 — interviewers 는 이름만이라 소속 칩을 못 만든다
        assert app['iv'] == [{'t': 'A팀', 'n': '김면접'}]


t('엔진 입력 필드와 attrs 가 분리되어 있다', _attrs_not_engine)

print('\n면접관 미매칭 제외')


def _excluded():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접'), (2, None)],
                      'B팀': [(2, None), (3, '박면접')]})
        res = build(tmp)
        ids = {a['id'] for a in res['apps']}
        assert ids == {1, 3}, ids
        ex = res['excluded']
        assert len(ex) == 1 and ex[0]['id'] == 2
        assert ex[0]['reason'] == '면접관 미매칭'
        assert ex[0]['teams'] == ['A팀', 'B팀'], ex[0]
        assert res['meta']['requests_total'] == 4
        assert res['meta']['requests_matched'] == 2


t('요청 전건 미매칭이면 excluded 로 빠진다', _excluded)


def _partial():
    with tempfile.TemporaryDirectory() as tmp:
        # 1번은 A팀에서만 면접관이 잡혔다 — 대상으로 남되 B팀 요청은 버려진다
        fixture(tmp, {'A팀': [(1, '김면접')], 'B팀': [(1, None)]})
        res = build(tmp)
        assert len(res['apps']) == 1 and not res['excluded']
        app = res['apps'][0]
        assert app['teams'] == ['A팀'], app['teams']
        assert app['dropped_teams'] == ['B팀'], app['dropped_teams']


t('일부 팀만 미매칭이면 그 팀 요청만 버리고 지원자는 유지한다', _partial)


def _joint():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')], 'B팀': [(1, '박면접')]})
        app = build(tmp)['apps'][0]
        assert app['teams'] == ['A팀', 'B팀']
        assert app['interviewers'] == ['김면접', '박면접']


t('복수 팀 요청은 합동면접으로 합쳐진다', _joint)


def _no_master():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')]})
        _sheet(os.path.join(tmp, '희망지원자_B팀_re.xlsx'),
               ['지원자 번호', '한글성명', '면접관'], [[999, '유령', '최면접']])
        res = build(tmp)
        assert [e['reason'] for e in res['excluded']] == ['마스터 미존재']


t('마스터에 없는 지원자는 사유와 함께 excluded', _no_master)

print('\n부분 실패 내성')


def _broken():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')], 'B팀': [(2, '박면접')]})
        with open(os.path.join(tmp, '희망지원자_깨진팀_re.xlsx'), 'wb') as f:
            f.write(b'this is not a zip container')
        res = build(tmp)
        assert len(res['apps']) == 2, '나머지 파일이 중단됨'
        assert res['meta']['files'] == 2
        failed = res['meta']['failed_files']
        assert len(failed) == 1 and '깨진팀' in failed[0]['file'], failed


t('엑셀 1개가 깨져도 나머지 팀은 파싱된다', _broken)


def _no_header():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')]})
        _sheet(os.path.join(tmp, '희망지원자_무헤더팀_re.xlsx'),
               ['이상한', '헤더', '뿐'], [['x', 'y', 'z']])
        res = build(tmp)
        assert len(res['apps']) == 1
        assert len(res['meta']['failed_files']) == 1


t('헤더 행을 못 찾은 파일은 failed_files 로 격리된다', _no_header)


def _temp_file_ignored():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')]})
        with open(os.path.join(tmp, '~$희망지원자_A팀_re.xlsx'), 'wb') as f:
            f.write(b'excel lock file')
        res = build(tmp)
        assert not res['meta']['failed_files'], res['meta']['failed_files']
        assert res['meta']['files'] == 1


t('엑셀 잠금 파일(~$)은 무시한다', _temp_file_ignored)

print('\n경고 전달')


def _warn():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접'), (2, None)]})
        w = ' '.join(build(tmp)['meta']['warnings'])
        assert '면접관 미기재' in w, w
        assert '[A팀]' in w, w


t('파서 경고가 팀명과 함께 meta.warnings 로 올라온다', _warn)


def _guess_warn():
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')]})
        # 면접관 헤더가 '인원'인 로봇응용기술팀 케이스 — 값 패턴 추정 경로
        _sheet(os.path.join(tmp, '희망지원자_추정팀_re.xlsx'),
               ['지원자 번호', '한글성명', '인원'],
               [[1, '이름', '최면접'], [1, '이름', '정면접']])
        w = ' '.join(build(tmp)['meta']['warnings'])
        assert '값 패턴으로 추정' in w, w


t('값 패턴 추정은 반드시 경고를 남긴다', _guess_warn)

print('\nNFD 파일명 (macOS)')


def _nfd():
    import unicodedata
    with tempfile.TemporaryDirectory() as tmp:
        fixture(tmp, {'A팀': [(1, '김면접')]})
        for name in list(os.listdir(tmp)):
            nfd = unicodedata.normalize('NFD', name)
            if nfd != name:
                shutil.move(os.path.join(tmp, name), os.path.join(tmp, nfd))
        res = build(tmp)
        assert len(res['apps']) == 1, 'NFD 정규화된 파일명을 읽지 못함'


t('NFD 로 정규화된 한글 파일명도 읽는다', _nfd)

print('\n실 데이터 회귀')
DATA = os.path.join(HERE, '..', 'data')
if os.path.isdir(DATA) and os.listdir(DATA):
    def _real():
        res = build(DATA)
        m = res['meta']
        assert (m['files'], m['requests_total'], m['requests_matched']) == (8, 109, 69), m
        assert (len(res['apps']), len(res['excluded'])) == (60, 23)
        edu = {e: sum(1 for a in res['apps'] if a['edu'] == e) for e in ['학사', '석사', '박사']}
        assert edu == {'학사': 45, '석사': 14, '박사': 1}, edu
        ivs = {i for a in res['apps'] for i in a['interviewers']}
        assert len(ivs) == 43, len(ivs)
        assert sum(1 for a in res['apps'] if len(a['teams']) > 1) == 9
        dem = {}
        for a in res['apps']:
            for t_ in a['teams']:
                dem[t_] = dem.get(t_, 0) + 1
        assert dem['미래혁신팀'] == 17 and dem['프로세스개선팀'] == 4, dem
        # 학과명을 면접관으로 오인하던 결함의 회귀 검사
        assert not [i for i in ivs if i.endswith(('학과', '학부', '대학교'))], ivs

    t('요청 109 → 매칭 69 · 대상 60명 · 면접관 43명 · 합동 9건', _real)
else:
    print('  --  data/ 없음 — 건너뜀')

print(f'\n{PASS[0]} passed\n')
