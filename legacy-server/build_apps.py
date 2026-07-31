# -*- coding: utf-8 -*-
"""팀 회신 엑셀 + 지원자 마스터 → 편성 엔진 입력(applicants.json)

parse_val.py 는 "엑셀 한 장을 행으로 만드는 것"만 안다.
대상 선별(면접관 미매칭 제외)과 마스터 조인은 이 계층이 맡는다.
"""
import glob
import os
import re
import unicodedata
from datetime import datetime

import openpyxl

from parse_val import KEY, STD, find_header_row, parse_team

CRS = {'과정1': '학사', '과정2': '석사', '과정3': '박사'}
EDU_ORDER = ['학사', '석사', '박사']
MASTER = '취합파일.xlsx'


def _nfc(s):
    """macOS 스테이징본은 파일명이 NFD로 정규화되어 있다. 비교는 NFC로 맞춘다."""
    return unicodedata.normalize('NFC', s)


def _find(data_dir, pattern):
    """NFC 정규화 기준으로 파일을 찾는다 (glob 은 NFD 이름을 놓친다)."""
    out = []
    for name in os.listdir(data_dir):
        if re.fullmatch(pattern, _nfc(name)) and not name.startswith('~$'):
            out.append(os.path.join(data_dir, name))
    return sorted(out, key=lambda p: _nfc(os.path.basename(p)))


def _read_master(path):
    """마스터 전 컬럼을 그대로 보존한다 — attrs 원천 (D-2: 화면 표시·필터 전용)."""
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    hr = find_header_row(ws)
    if hr is None:
        raise ValueError(f'{os.path.basename(path)}: 헤더 행(지원자 번호)을 찾지 못함')
    cols = {}
    for c in range(1, ws.max_column + 1):
        v = ws.cell(hr, c).value
        if isinstance(v, str) and v not in cols:
            cols[v] = c
    master = {}
    for r in range(hr + 1, ws.max_row + 1):
        aid = ws.cell(r, cols[KEY]).value
        if aid is None:
            continue
        master[aid] = {k: ws.cell(r, c).value for k, c in cols.items()}
    return master, set(cols), hr


def _jsonable(v):
    if isinstance(v, datetime):
        return v.strftime('%Y-%m-%d')
    return v


def build(data_dir):
    data_dir = os.path.abspath(data_dir)
    warnings, failed = [], []

    mpaths = _find(data_dir, re.escape(MASTER))
    if not mpaths:
        raise FileNotFoundError(f'{MASTER} 이 {data_dir} 에 없습니다')
    master, known, mhr = _read_master(mpaths[0])
    if mhr != 4:
        warnings.append(f'[마스터] 헤더 행이 표준(4행)과 다름 → {mhr}행')

    teams = {}
    for path in _find(data_dir, r'희망지원자_.+\.xlsx'):
        base = _nfc(os.path.basename(path))
        team = re.sub(r'^희망지원자_|_rev?\.xlsx$|\.xlsx$', '', base)
        try:
            parsed, warn = parse_team(path, known)
        except Exception as e:                       # 한 파일이 깨져도 나머지는 계속 간다
            failed.append({'file': base, 'error': f'{type(e).__name__}: {e}'})
            continue
        if parsed is None:
            failed.append({'file': base, 'error': '; '.join(warn)})
            continue
        teams[team] = parsed
        warnings += [f'[{team}] {w}' for w in warn]

    # 요청 취합 — 지원자 1명이 여러 팀에 걸릴 수 있다(합동면접)
    reqs = {}
    total = 0
    for team, parsed in teams.items():
        for row in parsed['rows']:
            aid = row[KEY]
            total += 1
            reqs.setdefault(aid, []).append({'team': team, 'interviewer': row.get('면접관')})

    apps, excluded = [], []
    matched = 0
    for aid, rs in reqs.items():
        ok = [r for r in rs if r['interviewer']]
        matched += len(ok)
        m = master.get(aid)
        if m is None:
            excluded.append({'id': aid, 'name': None, 'reason': '마스터 미존재',
                             'teams': sorted({r['team'] for r in rs})})
            continue
        if not ok:                                    # 면접관 미매칭은 대상에서 제외 (담당자 방침)
            excluded.append({'id': aid, 'name': m.get('한글성명'), 'reason': '면접관 미매칭',
                             'teams': sorted({r['team'] for r in rs})})
            continue
        edu = CRS.get(m.get('최종학력_학교유형'))
        if edu is None:
            excluded.append({'id': aid, 'name': m.get('한글성명'),
                             'reason': f"학력 구분 불명({m.get('최종학력_학교유형')})",
                             'teams': sorted({r['team'] for r in rs})})
            continue
        apps.append({
            'id': aid,
            'name': m.get('한글성명'),
            'edu': edu,
            'teams': sorted({r['team'] for r in ok}),
            'interviewers': sorted({r['interviewer'] for r in ok}),
            # 화면은 면접관을 소속과 함께 칩으로 보여준다 — interviewers 는 이름만 남기므로 짝을 따로 싣는다
            'iv': sorted(({'t': r['team'], 'n': r['interviewer']} for r in ok),
                         key=lambda x: (x['t'], x['n'])),
            'attrs': {k: _jsonable(v) for k, v in m.items()},
            'dropped_teams': sorted({r['team'] for r in rs if not r['interviewer']}),
        })

    apps.sort(key=lambda a: (EDU_ORDER.index(a['edu']), a['teams'][0], a['id']))

    return {
        'meta': {
            'parsed_at': datetime.now().isoformat(timespec='seconds'),
            'files': len(teams),
            'requests_total': total,
            'requests_matched': matched,
            'applicants_total': len(reqs),
            'warnings': warnings,
            'failed_files': failed,
        },
        'apps': apps,
        'excluded': excluded,
    }


if __name__ == '__main__':
    import json
    import sys

    d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'data')
    res = build(d)
    m = res['meta']
    print(f"파일 {m['files']}개 · 요청 {m['requests_total']}건 → 매칭 {m['requests_matched']}건")
    print(f"지원자 {m['applicants_total']}명 → 대상 {len(res['apps'])}명 · 제외 {len(res['excluded'])}명")
    dem = {}
    for a in res['apps']:
        for t in a['teams']:
            dem[t] = dem.get(t, 0) + 1
    print('학력:', {e: sum(1 for a in res['apps'] if a['edu'] == e) for e in EDU_ORDER})
    print('팀 수요:', dict(sorted(dem.items(), key=lambda x: -x[1])))
    print('면접관:', len({i for a in res['apps'] for i in a['interviewers']}), '명')
    print('합동:', sum(1 for a in res['apps'] if len(a['teams']) > 1), '건')
    for w in m['warnings']:
        print('  경고', w)
    for f in m['failed_files']:
        print('  실패', f)
    # encoding 을 명시하지 않으면 Windows 가 cp949 로 쓴다 — Node 가 UTF-8 로 읽어 한글이 깨진다
    with open('applicants.json', 'w', encoding='utf-8') as f:
        json.dump(res, f, ensure_ascii=False)
