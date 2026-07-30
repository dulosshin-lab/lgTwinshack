# -*- coding: utf-8 -*-
"""메모 저장 자체 점검 — python3 tests/test_store.py

sqlite 라 로직이 얇지만 얇은 곳에서 틀리면 평가 기록이 사라진다:
upsert 가 덮어쓰는지, 빈 본문이 행을 지우는지, 심사위원별로 분리되는지.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server'))
import store  # noqa: E402


def main():
    store.DB = os.path.join(tempfile.mkdtemp(), 'memo.db')
    store.init()

    assert store.get_memos(1) == [], '빈 상태'

    store.put_memo(1, '마스티', '첫 메모', '2026-07-30 10:00:00')
    m = store.get_memos(1)
    assert len(m) == 1 and m[0]['body'] == '첫 메모', m

    # 같은 심사위원이 다시 쓰면 덮어쓴다 (행이 늘지 않는다)
    store.put_memo(1, '마스티', '고친 메모', '2026-07-30 10:05:00')
    m = store.get_memos(1)
    assert len(m) == 1 and m[0]['body'] == '고친 메모', m
    assert m[0]['updated_at'] == '2026-07-30 10:05:00', m

    # 다른 심사위원은 따로 쌓인다
    store.put_memo(1, '코토루', '다른 위원 메모', '2026-07-30 10:06:00')
    assert len(store.get_memos(1)) == 2, store.get_memos(1)

    # 다른 지원자와 섞이지 않는다
    store.put_memo(2, '마스티', '다른 지원자', '2026-07-30 10:07:00')
    assert len(store.get_memos(1)) == 2 and len(store.get_memos(2)) == 1

    # 빈 본문은 행을 지운다 — 빈 껍데기가 목록에 남으면 안 된다
    store.put_memo(1, '마스티', '   ', '2026-07-30 10:08:00')
    left = store.get_memos(1)
    assert len(left) == 1 and left[0]['interviewer'] == '코토루', left

    # 없는 행을 지워도 터지지 않는다
    store.put_memo(9, '없는사람', '', '2026-07-30 10:09:00')

    assert len(store.all_memos()) == 2, store.all_memos()

    # 키가 없으면 조용히 빈 질문지를 만들지 않고 이유를 말한다
    store.API_KEY = ''
    try:
        store.make_questions(1, {'학력': '학사'}, '2026-07-30 10:10:00')
        raise AssertionError('키 없이 통과해서는 안 된다')
    except RuntimeError as e:
        assert 'LLM_API_KEY' in str(e), e

    _versions()
    _moves()
    print('test_store 통과')


def _moves():
    """수동 이동 로그 (FR-19) — 재통보 대상 추적용이라 순서와 좌표가 정확해야 한다."""
    assert store.list_moves() == [], '빈 상태'

    store.add_move(101, {'day': 0, 'slot': 1, 'room': 0},
                   {'day': 0, 'slot': 5, 'room': 2}, '본인 요청', '2026-07-30 12:00:00')
    m = store.list_moves()
    assert len(m) == 1, m
    assert (m[0]['from_day'], m[0]['from_slot'], m[0]['from_room']) == (0, 1, 0), m[0]
    assert (m[0]['to_day'], m[0]['to_slot'], m[0]['to_room']) == (0, 5, 2), m[0]
    assert m[0]['note'] == '본인 요청'

    # 같은 사람을 두 번 옮기면 두 줄로 쌓인다 — 덮어쓰면 경로를 잃는다
    store.add_move(101, {'day': 0, 'slot': 5, 'room': 2},
                   {'day': 1, 'slot': 0, 'room': 1}, '', '2026-07-30 12:05:00')
    m = store.list_moves()
    assert len(m) == 2, m
    assert m[0]['created_at'] == '2026-07-30 12:05:00', '최신이 먼저'

    store.clear_moves()
    assert store.list_moves() == []


def _versions():
    """편성 버전 (D-13) — pinned 좌표가 그대로 왕복해야 격자를 복원할 수 있다."""
    assert store.list_versions() == [], '빈 상태'

    pinned = [{'id': 1, 'day': 0, 'slot': 0, 'room': 0},
              {'id': 2, 'day': 0, 'slot': 1, 'room': 0}]
    cfg = {'sessions': 14, 'amSessions': 7, 'rooms': {'학사': 3}}
    v = store.save_version('초안', '자동 편성', cfg, pinned, '2026-07-30 11:00:00')
    assert v['id'] == 1 and v['label'] == '초안', v

    got = store.get_version(v['id'])
    assert got['pinned'] == pinned, got['pinned']      # 좌표 무손실
    assert got['cfg'] == cfg, got['cfg']               # cfg 도 dict 로 돌아온다

    # 목록은 pinned 를 싣지 않고 개수만 준다
    lst = store.list_versions()
    assert len(lst) == 1 and lst[0]['n'] == 2 and 'pinned' not in lst[0], lst

    # 저장은 덮어쓰지 않고 쌓인다 — 초안과 재배정본을 나란히 둔다
    store.save_version('재배정 후', '', cfg, pinned[:1], '2026-07-30 11:30:00')
    lst = store.list_versions()
    assert len(lst) == 2 and lst[0]['label'] == '재배정 후', lst   # 최신이 먼저

    assert store.get_version(999) is None, '없는 버전은 None'

    store.delete_version(1)
    assert [x['label'] for x in store.list_versions()] == ['재배정 후']


if __name__ == '__main__':
    main()
