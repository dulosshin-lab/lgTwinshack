# -*- coding: utf-8 -*-
"""면접 메모 저장 + 질문지 생성 — 데모용 로컬 저장 계층

메모는 심사위원 43명이 각자 적는 데이터라 브라우저(localStorage)에 둘 수 없다.
Webex 링크는 HR 한 명의 값이라 브라우저가 맞았지만, 메모는 소실되면 안 되는 원본이다.

의존성 없음 — sqlite3 는 표준 라이브러리다.
ponytail: demo 전제. 인증 없음 · 127.0.0.1 바인딩에 기댄다.
          다중 기기로 열려면 심사위원 인증과 행 단위 접근 제어가 먼저 필요하다.
"""
import json
import os
import sqlite3
import ssl
import threading
import urllib.error
import urllib.request

DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'memo.db')

# sqlite 는 스레드 간 커넥션 공유를 막는다. ThreadingHTTPServer 라 요청마다 새로 연다.
_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS memo (
  applicant_id INTEGER NOT NULL,
  interviewer  TEXT    NOT NULL,
  body         TEXT    NOT NULL DEFAULT '',
  updated_at   TEXT    NOT NULL,
  PRIMARY KEY (applicant_id, interviewer)
);
CREATE TABLE IF NOT EXISTS questions (
  applicant_id INTEGER PRIMARY KEY,
  body         TEXT NOT NULL,
  model        TEXT NOT NULL,
  created_at   TEXT NOT NULL
);
-- 수동 이동 로그 (FR-19). 누가 어디서 어디로 갔는지 남긴다 — 재통보 대상 추적과 감사용.
-- 버전(스냅샷)과 별개다: 버전은 "그때의 배치", 로그는 "무엇을 건드렸나".
CREATE TABLE IF NOT EXISTS move_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  applicant_id INTEGER NOT NULL,
  from_day     INTEGER NOT NULL, from_slot INTEGER NOT NULL, from_room INTEGER NOT NULL,
  to_day       INTEGER NOT NULL, to_slot   INTEGER NOT NULL, to_room   INTEGER NOT NULL,
  note         TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL
);
-- 편성 버전 (D-13). pinned 가 60명 전체 좌표라 이것만으로 격자가 무손실 복원된다.
CREATE TABLE IF NOT EXISTS version (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  cfg        TEXT NOT NULL,
  pinned     TEXT NOT NULL,
  created_at TEXT NOT NULL
);
"""


def _conn():
    c = sqlite3.connect(DB, timeout=5)
    c.row_factory = sqlite3.Row
    return c


def init():
    with _lock, _conn() as c:
        c.executescript(SCHEMA)


# ---------- 메모 ----------

def get_memos(applicant_id):
    with _lock, _conn() as c:
        rows = c.execute(
            'SELECT interviewer, body, updated_at FROM memo WHERE applicant_id=? ORDER BY interviewer',
            (applicant_id,)).fetchall()
    return [dict(r) for r in rows]


def put_memo(applicant_id, interviewer, body, now):
    """빈 본문은 행을 지운다 — 지운 메모가 빈 껍데기로 남으면 목록이 지저분해진다."""
    with _lock, _conn() as c:
        if body.strip():
            c.execute(
                'INSERT INTO memo(applicant_id, interviewer, body, updated_at) VALUES(?,?,?,?) '
                'ON CONFLICT(applicant_id, interviewer) DO UPDATE SET body=excluded.body, '
                'updated_at=excluded.updated_at',
                (applicant_id, interviewer, body, now))
        else:
            c.execute('DELETE FROM memo WHERE applicant_id=? AND interviewer=?',
                      (applicant_id, interviewer))
    return get_memos(applicant_id)


def all_memos():
    """CSV 내려받기용 — 지원자·심사위원 전체."""
    with _lock, _conn() as c:
        rows = c.execute('SELECT applicant_id, interviewer, body, updated_at FROM memo '
                         'ORDER BY applicant_id, interviewer').fetchall()
    return [dict(r) for r in rows]


# ---------- 수동 이동 로그 ----------

def add_move(applicant_id, frm, to, note, now):
    with _lock, _conn() as c:
        c.execute('INSERT INTO move_log(applicant_id, from_day, from_slot, from_room, '
                  'to_day, to_slot, to_room, note, created_at) VALUES(?,?,?,?,?,?,?,?,?)',
                  (applicant_id, frm['day'], frm['slot'], frm['room'],
                   to['day'], to['slot'], to['room'], note, now))
    return list_moves()


def list_moves(limit=200):
    with _lock, _conn() as c:
        rows = c.execute('SELECT * FROM move_log ORDER BY id DESC LIMIT ?', (limit,)).fetchall()
    return [dict(r) for r in rows]


def clear_moves():
    with _lock, _conn() as c:
        c.execute('DELETE FROM move_log')


# ---------- 편성 버전 ----------

def list_versions():
    """목록은 pinned 를 싣지 않는다 — 60명 좌표 × 버전 수가 화면에 필요 없다."""
    with _lock, _conn() as c:
        rows = c.execute('SELECT id, label, note, created_at, '
                         'json_array_length(pinned) AS n '
                         'FROM version ORDER BY id DESC').fetchall()
    return [dict(r) for r in rows]


def get_version(vid):
    with _lock, _conn() as c:
        r = c.execute('SELECT id, label, note, cfg, pinned, created_at FROM version WHERE id=?',
                      (vid,)).fetchone()
    if not r:
        return None
    d = dict(r)
    d['cfg'] = json.loads(d['cfg'])
    d['pinned'] = json.loads(d['pinned'])
    return d


def save_version(label, note, cfg, pinned, now):
    with _lock, _conn() as c:
        cur = c.execute('INSERT INTO version(label, note, cfg, pinned, created_at) VALUES(?,?,?,?,?)',
                        (label, note, json.dumps(cfg, ensure_ascii=False),
                         json.dumps(pinned, ensure_ascii=False), now))
        vid = cur.lastrowid
    return get_version(vid)


def delete_version(vid):
    with _lock, _conn() as c:
        c.execute('DELETE FROM version WHERE id=?', (vid,))


# ---------- 질문지 ----------

API_URL = os.environ.get('LLM_API_URL', 'https://api.deepseek.com/chat/completions')
def _api_key():
    """환경변수 → secrets_local.py 순으로 찾는다.
    secrets_local.py 는 .gitignore 에 있어 키가 git 이력에 남지 않는다."""
    if os.environ.get('LLM_API_KEY'):
        return os.environ['LLM_API_KEY']
    try:
        import secrets_local
        return getattr(secrets_local, 'LLM_API_KEY', '')
    except ImportError:
        return ''


API_KEY = _api_key()
# flash 는 pro 보다 빠르다. 질문지는 초안이라 속도가 품질보다 중요하다.
# 바꾸려면 export LLM_MODEL=deepseek-v4-pro
MODEL = os.environ.get('LLM_MODEL', 'deepseek-v4-flash')

PROMPT = (
    '너는 기술직 신입 채용 면접관을 돕는다. 아래 지원자 요약을 보고 면접 질문지를 만들어라.\n'
    '- 전공·학력·지망 직무에 근거한 기술 질문 4개\n'
    '- 지원 동기·직무 적합성을 보는 질문 2개\n'
    '- 각 질문에 "무엇을 확인하려는 질문인지" 한 줄을 붙인다\n'
    '- 마크다운 없이 번호 목록으로만 쓴다\n\n'
)


def _ssl_ctx():
    """macOS 의 python.org 빌드는 OpenSSL 이 시스템 키체인을 못 읽어
    'CERTIFICATE_VERIFY_FAILED' 로 떨어진다. certifi 번들이 있으면 그걸 쓴다.
    검증을 끄지는 않는다 — 키가 실려 나가는 요청이다."""
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def get_questions(applicant_id):
    with _lock, _conn() as c:
        r = c.execute('SELECT body, model, created_at FROM questions WHERE applicant_id=?',
                      (applicant_id,)).fetchone()
    return dict(r) if r else None


def make_questions(applicant_id, summary, now):
    """summary 는 호출자가 이미 최소화한 dict 다 — 이름·생년월일·성별·국적·병역은 담기지 않는다(NR-06).
    이 함수는 받은 것만 보낸다. 최소 전송의 책임은 호출자에게 있다."""
    if not API_KEY:
        raise RuntimeError('LLM 키가 없습니다. export LLM_API_KEY=... 로 주거나 '
                           'server/secrets_local.py 에 LLM_API_KEY 를 넣으세요 '
                           '(그 파일은 .gitignore 에 있습니다). 소스에 직접 적지 마세요.')
    payload = json.dumps({
        'model': MODEL,
        'messages': [{'role': 'user',
                      'content': PROMPT + json.dumps(summary, ensure_ascii=False, indent=1)}],
        'stream': False,
    }).encode('utf-8')
    req = urllib.request.Request(API_URL, data=payload, method='POST', headers={
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + API_KEY,
    })
    try:
        # 실측 107초 — 추론 모델이라 느리다. 60초로는 정상 응답도 끊긴다.
        with urllib.request.urlopen(req, timeout=180, context=_ssl_ctx()) as r:
            data = json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', 'replace')[:300]
        raise RuntimeError(f'LLM 응답 오류 {e.code} — {detail}')
    except urllib.error.URLError as e:
        raise RuntimeError(f'LLM 서버에 연결할 수 없습니다 — {e.reason}')

    body = (data.get('choices') or [{}])[0].get('message', {}).get('content', '').strip()
    if not body:
        raise RuntimeError('LLM 이 빈 응답을 보냈습니다')
    with _lock, _conn() as c:
        c.execute('INSERT INTO questions(applicant_id, body, model, created_at) VALUES(?,?,?,?) '
                  'ON CONFLICT(applicant_id) DO UPDATE SET body=excluded.body, '
                  'model=excluded.model, created_at=excluded.created_at',
                  (applicant_id, body, MODEL, now))
    return {'body': body, 'model': MODEL, 'created_at': now}
