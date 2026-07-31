# -*- coding: utf-8 -*-
"""로컬 웹서버 — 엑셀 업로드 수신 · 파싱 기동 · 빌드된 화면 서빙

의존성 없음(표준 라이브러리 + openpyxl). 127.0.0.1 에만 바인딩한다.
실행: python3 server/app.py [포트]
"""
import json
import os
import re
import sys
import unicodedata
import webbrowser
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import store  # noqa: E402
from build_apps import build  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
DIST = os.path.join(ROOT, 'web', 'dist')
MAX_UPLOAD = 20 * 1024 * 1024          # 회신 파일은 20KB 남짓 — 20MB면 충분히 넉넉하다
XLSX_MAGIC = b'PK\x03\x04'             # xlsx 는 zip 컨테이너다

NO_BUILD = """<!doctype html><meta charset="utf-8">
<title>빌드 필요</title>
<body style="font:15px/1.7 -apple-system,sans-serif;max-width:640px;margin:80px auto;padding:0 24px">
<h1 style="font-size:20px">화면이 아직 빌드되지 않았습니다</h1>
<p><code>web/dist/</code> 가 비어 있습니다. 개발자가 아래를 한 번 실행해야 합니다.</p>
<pre style="background:#f5f5f5;padding:16px;border-radius:4px">cd web
npm install
npm run build</pre>
<p>API 는 지금도 동작합니다 — <a href="/api/applicants">/api/applicants</a></p>
</body>"""


def utf8(s):
    """HTTP 헤더와 요청 라인은 latin-1 로 디코드되어 들어온다.
    한글이 퍼센트 인코딩 없이 오면 mojibake 가 되므로 UTF-8 로 되돌린다.
    (그대로 두면 C1 제어문자가 섞여 JSON 응답까지 깨진다)"""
    try:
        return s.encode('latin-1').decode('utf-8')
    except (UnicodeEncodeError, UnicodeDecodeError):
        return s


def _csv(v):
    s = '' if v is None else str(v)
    return '"' + s.replace('"', '""').replace('\r\n', ' ').replace('\n', ' ') + '"'


def now_iso():
    return datetime.now().replace(microsecond=0).isoformat(' ')


def find_app(aid):
    for a in build(DATA)['apps']:
        if a['id'] == aid:
            return a
    return None


# LLM 에 나가는 필드는 여기서만 정한다. 프런트가 무엇을 보내든 서버가 요약을 새로 만든다 —
# 최소 전송(NR-06)을 클라이언트 신뢰에 맡기면 언젠가 새는 필드가 생긴다.
# 제외: 이름 · 지원자번호 · 생년월일 · 나이 · 성별 · 국적 · 병역 · 계급 · 학교명 · 학점 · 어학 · 자격증
LLM_FIELDS = ['최종학력_주전공', '최종학력_복수/부전공명', '1지망_직무', 'R&D/N-R&D']


def _named_moves():
    """로그는 id 만 들고 있다 — 읽을 때 이름을 붙인다. 이름이 바뀌어도 로그가 안 틀어진다."""
    names = {a['id']: a['name'] for a in build(DATA)['apps']}
    return [{**m, 'name': names.get(m['applicant_id'], '(제외됨)')} for m in store.list_moves()]


def llm_summary(app):
    at = app.get('attrs') or {}
    out = {'학력': app['edu'], '참여팀': app['teams']}
    for k in LLM_FIELDS:
        if at.get(k):
            out[k] = at[k]
    return out


def safe_name(raw):
    """업로드 파일명 정리 — 경로 요소를 버리고 한글은 NFC 로 맞춘다."""
    name = utf8(unquote(raw or ''))
    name = unicodedata.normalize('NFC', name).replace('\\', '/')
    name = os.path.basename(name).strip()
    return re.sub(r'[\x00-\x1f\x7f-\x9f]', '', name)     # C0·C1 제어문자 제거


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIST, **kw)

    def log_message(self, fmt, *args):
        if '/api/' in (self.path or ''):
            sys.stderr.write('  %s %s\n' % (self.command, self.path))

    # ---------- 응답 헬퍼 ----------
    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def _csv_download(self, text, filename):
        body = ('﻿' + text).encode('utf-8')       # BOM — 엑셀이 UTF-8 로 열도록
        self.send_response(200)
        self.send_header('Content-Type', 'text/csv; charset=utf-8')
        self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def _qs_int(self, key):
        v = parse_qs(urlparse(self.path).query).get(key, [''])[0]
        return int(v) if v.isdigit() else None

    def _body_json(self):
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            return None
        if n <= 0 or n > 1024 * 1024:                 # 메모 한 건에 1MB 는 넉넉하다
            return None
        try:
            return json.loads(self.rfile.read(n).decode('utf-8'))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def _html(self, text, code=200):
        body = text.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ---------- 라우팅 ----------
    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/api/applicants':
            try:
                self._json(build(DATA))
            except Exception as e:
                self._json({'error': f'{type(e).__name__}: {e}'}, 500)
            return
        if path == '/api/files':
            names = sorted(unicodedata.normalize('NFC', n) for n in os.listdir(DATA)
                           if n.lower().endswith('.xlsx') and not n.startswith('~$'))
            self._json({'files': names})
            return
        if path == '/api/meeting':
            aid = self._qs_int('id')
            if aid is None:
                self._json({'error': 'id 가 필요합니다'}, 400)
                return
            self._json({'memos': store.get_memos(aid), 'questions': store.get_questions(aid)})
            return
        if path == '/api/versions':
            vid = self._qs_int('id')
            if vid is None:
                self._json({'versions': store.list_versions()})
                return
            v = store.get_version(vid)
            self._json(v) if v else self._json({'error': f'없는 버전 — {vid}'}, 404)
            return
        if path == '/api/moves':
            self._json({'moves': _named_moves()})
            return
        if path == '/api/moves.csv':
            out = ['시각,지원자번호,지원자,이동전(일/세션/조),이동후(일/세션/조),메모']
            for m in _named_moves():
                out.append(','.join(_csv(x) for x in (
                    m['created_at'], m['applicant_id'], m['name'],
                    f"{m['from_day'] + 1}/{m['from_slot'] + 1}/{m['from_room'] + 1}",
                    f"{m['to_day'] + 1}/{m['to_slot'] + 1}/{m['to_room'] + 1}", m['note'])))
            self._csv_download('\n'.join(out), 'moves.csv')
            return
        if path == '/api/memos.csv':
            rows = store.all_memos()
            names = {a['id']: a['name'] for a in build(DATA)['apps']}
            out = ['지원자번호,지원자,심사위원,수정시각,메모']
            for r in rows:
                out.append(','.join(_csv(x) for x in (
                    r['applicant_id'], names.get(r['applicant_id'], ''),
                    r['interviewer'], r['updated_at'], r['body'])))
            self._csv_download('\n'.join(out), 'memos.csv')
            return
        if not os.path.isdir(DIST) or not os.path.exists(os.path.join(DIST, 'index.html')):
            self._html(NO_BUILD, 200)
            return
        if path != '/' and not os.path.exists(os.path.join(DIST, path.lstrip('/'))):
            self.path = '/'                       # SPA — 알 수 없는 경로는 index.html
        super().do_GET()

    def do_POST(self):
        path = self.path.split('?')[0]
        if path == '/api/memo':
            d = self._body_json() or {}
            aid, iv = d.get('id'), (d.get('interviewer') or '').strip()
            if not isinstance(aid, int) or not iv:
                self._json({'error': 'id · interviewer 가 필요합니다'}, 400)
                return
            app = find_app(aid)
            if app is None:
                self._json({'error': f'없는 지원자 — {aid}'}, 404)
                return
            if iv not in app['interviewers']:
                self._json({'error': f'{app["name"]} 의 면접관이 아닙니다 — {iv}'}, 400)
                return
            body = str(d.get('body') or '')[:4000]
            self._json({'memos': store.put_memo(aid, iv, body, now_iso())})
            return
        if path == '/api/moves':
            d = self._body_json() or {}
            aid, frm, to = d.get('id'), d.get('from'), d.get('to')
            ok = (isinstance(aid, int)
                  and all(isinstance(x, dict) and all(isinstance(x.get(k), int)
                          for k in ('day', 'slot', 'room')) for x in (frm or {}, to or {})))
            if not ok:
                self._json({'error': 'id · from · to (day/slot/room) 가 필요합니다'}, 400)
                return
            if find_app(aid) is None:
                self._json({'error': f'없는 지원자 — {aid}'}, 404)
                return
            store.add_move(aid, frm, to, str(d.get('note') or '')[:200], now_iso())
            self._json({'moves': _named_moves()})
            return
        if path == '/api/versions':
            d = self._body_json() or {}
            label = (d.get('label') or '').strip()[:80]
            pinned = d.get('pinned')
            if not label or not isinstance(pinned, list) or not pinned:
                self._json({'error': 'label 과 pinned 가 필요합니다'}, 400)
                return
            ids = {a['id'] for a in build(DATA)['apps']}
            bad = [q for q in pinned
                   if not isinstance(q, dict) or q.get('id') not in ids
                   or not all(isinstance(q.get(k), int) for k in ('day', 'slot', 'room'))]
            if bad:
                self._json({'error': f'좌표가 잘못된 항목 {len(bad)}건'}, 400)
                return
            self._json(store.save_version(label, str(d.get('note') or '')[:500],
                                          d.get('cfg') or {}, pinned, now_iso()))
            return
        if path == '/api/questions':
            d = self._body_json() or {}
            aid = d.get('id')
            app = find_app(aid) if isinstance(aid, int) else None
            if app is None:
                self._json({'error': f'없는 지원자 — {aid}'}, 404)
                return
            # 드로어가 열릴 때 자동으로 부르므로 같은 지원자에 중복 호출이 들어온다.
            # 이미 있으면 저장분을 돌려준다 — '다시 생성'만 force 로 새로 만든다.
            if not d.get('force'):
                saved = store.get_questions(aid)
                if saved:
                    self._json(saved)
                    return
            try:
                self._json(store.make_questions(aid, llm_summary(app), now_iso()))
            except RuntimeError as e:
                self._json({'error': str(e)}, 502)
            return
        if path != '/api/upload':
            self._json({'error': '없는 경로'}, 404)
            return
        name = safe_name(self.headers.get('X-Filename'))
        if not name.lower().endswith('.xlsx'):
            self._json({'error': f'엑셀(.xlsx) 파일이 아닙니다 — {name or "(이름 없음)"}'}, 400)
            return
        try:
            size = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            size = 0
        if size <= 0 or size > MAX_UPLOAD:
            self._json({'error': f'파일 크기가 잘못되었습니다 ({size} bytes)'}, 400)
            return
        body = self.rfile.read(size)
        if not body.startswith(XLSX_MAGIC):
            self._json({'error': f'엑셀 파일 형식이 아닙니다 — {name}'}, 400)
            return
        os.makedirs(DATA, exist_ok=True)
        with open(os.path.join(DATA, name), 'wb') as f:
            f.write(body)
        self._json({'saved': name, 'bytes': len(body)})

    def do_DELETE(self):
        path = self.path.split('?')[0]
        if path == '/api/versions':
            vid = self._qs_int('id')
            if vid is None:
                self._json({'error': 'id 가 필요합니다'}, 400)
                return
            store.delete_version(vid)
            self._json({'deleted': vid, 'versions': store.list_versions()})
            return
        if path == '/api/moves':
            store.clear_moves()
            self._json({'moves': []})
            return
        if path != '/api/files':
            self._json({'error': '없는 경로'}, 404)
            return
        name = safe_name(self.path.split('?name=', 1)[1] if '?name=' in self.path else '')
        target = os.path.join(DATA, name)
        if not name.lower().endswith('.xlsx') or not os.path.isfile(target):
            self._json({'error': f'없는 파일 — {name}'}, 404)
            return
        os.remove(target)
        self._json({'deleted': name})


def serve(port):
    """포트가 이미 쓰이고 있으면 다음 포트로 옮긴다 — 다른 로컬 앱과 부딪혀도 멈추지 않게."""
    for p in range(port, port + 20):
        try:
            return ThreadingHTTPServer(('127.0.0.1', p), Handler), p
        except OSError:
            continue
    raise SystemExit(f'{port}~{port + 19} 사이에 쓸 수 있는 포트가 없습니다')


def main():
    want = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8765
    os.makedirs(DATA, exist_ok=True)
    store.init()
    srv, port = serve(want)
    if port != want:
        print(f'  (포트 {want} 이 사용 중이라 {port} 로 옮겼습니다)')
    url = f'http://127.0.0.1:{port}/'
    print(f'\n  면접 일정 자동편성 대시보드\n  {url}\n  데이터 폴더: {DATA}\n  종료: Ctrl+C\n')
    if '--no-browser' not in sys.argv:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\n  종료했습니다.')


if __name__ == '__main__':
    main()
