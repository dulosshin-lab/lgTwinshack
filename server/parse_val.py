# -*- coding: utf-8 -*-
"""검증 데이터 로버스트 파서 — 헤더 행 자동 탐지 + 컬럼명 기반 매핑 + 면접관 컬럼 휴리스틱"""
import openpyxl, glob, os, re, json, collections

STD = ['지원자 번호','한글성명','생년월일','나이','성별','국적','병역구분','복무 종료일','계급',
 '1지망_조직','1지망_직무','1지망_지역','R&D/N-R&D','직무','최종학력_학교유형','최종학력_학교명',
 '최종학력_졸업구분','최종학력_졸업일','최종학력_주전공','최종학력_환산학점','최종학력_전공환산학점']
KEY = '지원자 번호'

def find_header_row(ws, maxr=8):
    """'지원자 번호'가 있는 행 중 가장 아래 = 실제 데이터 직전 헤더"""
    cands=[r for r in range(1, min(maxr, ws.max_row)+1)
           if any(ws.cell(r,c).value==KEY for c in range(1, ws.max_column+1))]
    return max(cands) if cands else None

# 조직/학교/전공 등 사람 이름이 아닌 값을 걸러내는 접미사
NOT_NAME = ('학과','학부','대학교','대학','캠퍼스','전공','팀','과정','구','시','국','원','부','소')

def find_interviewer_col(ws, hr, known=None):
    """헤더 R1~hr 어디에든 '면접관'이 든 컬럼. 없으면 표준 밖 컬럼 중 사람이름 형태로 추정.
    known: 마스터에 존재하는 컬럼명 집합 — 표준 컬럼을 면접관으로 오인하지 않도록 제외한다."""
    for c in range(ws.max_column, 0, -1):
        for r in range(1, hr+1):
            v=ws.cell(r,c).value
            if isinstance(v,str) and '면접관' in v:
                return c, v, 'header'
    # fallback — 표준 컬럼이 아니고, 표준 컬럼 블록 뒤에 있으며, 값이 사람 이름 형태일 때만
    known = known or set()
    rows=[r for r in range(hr+1, ws.max_row+1) if ws.cell(r,1).value]
    last_std = max([c for c in range(1, ws.max_column+1)
                    if isinstance(ws.cell(hr,c).value,str) and
                       (ws.cell(hr,c).value in known or ws.cell(hr,c).value in STD)] or [0])
    for c in range(ws.max_column, last_std, -1):
        hdrs=[ws.cell(r,c).value for r in range(1,hr+1)]
        named=[h for h in hdrs if isinstance(h,str)]
        if any(h in STD or h in known or h in ('한글성','한글이름','한글성명','1차서류 결과') for h in named):
            continue
        vals=[ws.cell(r,c).value for r in rows]
        nn=[v for v in vals if isinstance(v,str) and 2<=len(v)<=6
            and re.fullmatch(r'[가-힣]+', v) and not v.endswith(NOT_NAME)]
        if len(nn)>=max(2, len(rows)*0.2):
            return c, named[-1] if named else '(무명 컬럼)', 'guess'
    return None, None, None

def parse_team(path, known=None):
    ws=openpyxl.load_workbook(path, data_only=True).worksheets[0]
    hr=find_header_row(ws)
    warn=[]
    if hr is None: return None, ['헤더 행(지원자 번호)을 찾지 못함']
    if hr!=4: warn.append(f'헤더 행이 표준(4행)과 다름 → {hr}행')
    # 컬럼명 → 인덱스 (첫 등장 우선)
    cmap={}
    for c in range(1, ws.max_column+1):
        v=ws.cell(hr,c).value
        if isinstance(v,str) and v not in cmap: cmap[v]=c
    missing=[k for k in STD if k not in cmap]
    if missing: warn.append('표준 컬럼 누락: '+', '.join(missing))
    icol, ihdr, how = find_interviewer_col(ws, hr, known)
    if icol is None: warn.append('면접관 컬럼을 찾지 못함')
    else:
        if ihdr!='면접관': warn.append(f'면접관 컬럼명이 비표준 → "{ihdr}"')
        if how=='guess': warn.append(f'면접관 컬럼을 값 패턴으로 추정 (헤더 "{ihdr}")')
    rows=[]
    for r in range(hr+1, ws.max_row+1):
        if not ws.cell(r, cmap[KEY]).value: continue
        d={k: ws.cell(r, cmap[k]).value for k in STD if k in cmap}
        d['면접관']= ws.cell(r, icol).value if icol else None
        d['_row']=r
        rows.append(d)
    nblank=sum(1 for d in rows if not d['면접관'])
    if nblank: warn.append(f'면접관 미기재 {nblank}/{len(rows)}건')
    return {'rows':rows,'header_row':hr,'icol':icol,'iheader':ihdr,'how':how,'cols':ws.max_column}, warn

if __name__=='__main__':
    B='/tmp/val/'
    CRS={'과정1':'학사','과정2':'석사','과정3':'박사'}
    JOB={'D01':'직무가','D02':'직무나','D03':'직무다','D04':'직무라','D05':'직무마'}
    # 마스터
    mws=openpyxl.load_workbook(B+'취합파일.xlsx', data_only=True).worksheets[0]
    mhr=find_header_row(mws); mcm={mws.cell(mhr,c).value:c for c in range(1,mws.max_column+1) if mws.cell(mhr,c).value}
    M={}
    for r in range(mhr+1, mws.max_row+1):
        i=mws.cell(r,mcm[KEY]).value
        if i: M[i]={k:mws.cell(r,mcm[k]).value for k in STD if k in mcm}
    print(f"마스터: 헤더 {mhr}행 · {len(M)}명")

    KNOWN={mws.cell(mhr,c).value for c in range(1,mws.max_column+1) if mws.cell(mhr,c).value}
    teams={}; diag=[]
    for f in sorted(glob.glob(B+'희망지원자_*.xlsx')):
        name=re.sub(r'^희망지원자_|_rev?\.xlsx$|\.xlsx$','',os.path.basename(f))
        d,w=parse_team(f, KNOWN); teams[name]=d
        diag.append({'team':name,'file':os.path.basename(f),'cols':d['cols'],'header_row':d['header_row'],
                     'iheader':d['iheader'],'how':d['how'],'n':len(d['rows']),
                     'iblank':sum(1 for x in d['rows'] if not x['면접관']),
                     'interviewers':sorted({x['면접관'] for x in d['rows'] if x['면접관']}),'warn':w})
    print(f"\n{'팀':<14}{'건수':>4}{'컬럼':>5}{'헤더':>4}  {'면접관헤더':<12}{'미기재':>5}  면접관")
    for d in diag:
        print(f"{d['team']:<14}{d['n']:>4}{d['cols']:>5}{d['header_row']:>4}  {str(d['iheader']):<12}{d['iblank']:>5}  {len(d['interviewers'])}명 {d['interviewers'][:4]}")
    print("\n--- 경고 ---")
    for d in diag:
        for w in d['warn']: print(f"  [{d['team']}] {w}")

    # 지원자 통합
    own=collections.defaultdict(list); iv=collections.defaultdict(list)
    for t,d in teams.items():
        for x in d['rows']:
            own[x['지원자 번호']].append(t)
            iv[x['지원자 번호']].append(x['면접관'])
    miss=[i for i in own if i not in M]
    print(f"\n요청 총 {sum(len(d['rows']) for d in teams.values())}건 · 고유 지원자 {len(own)}명 · 마스터 미존재 {len(miss)}")
    print("중복 요청:", sum(1 for v in own.values() if len(v)>1), "건 →",
          [(i, own[i]) for i in own if len(own[i])>1][:8])
    # 면접관 팀 간 중복
    itm=collections.defaultdict(set)
    for t,d in teams.items():
        for x in d['rows']:
            if x['면접관']: itm[x['면접관']].add(t)
    cross={k:sorted(v) for k,v in itm.items() if len(v)>1}
    print("복수 팀에 등장하는 면접관:", cross if cross else '없음')
    print("총 면접관 수:", len(itm))

    apps=[]
    for aid, tl in own.items():
        m=M.get(aid)
        if not m: continue
        ivs=sorted({v for v in iv[aid] if v})
        apps.append({'id':aid,'name':m['한글성명'],'teams':tl,'interviewers':ivs,
          'edu':CRS[m['최종학력_학교유형']],'job':JOB.get(m['직무'],m['직무']),'org':m['1지망_조직'],
          'region':str(m['1지망_지역']).replace('가상시 ',''),'gpa':m['최종학력_환산학점'],
          'age':m['나이'],'sex':'남' if m['성별']=='성별A' else '여'})
    apps.sort(key=lambda a:(['학사','석사','박사'].index(a['edu']), a['teams'][0], a['id']))
    print("\n학력:", collections.Counter(a['edu'] for a in apps))
    dem=collections.Counter()
    for a in apps:
        for t in a['teams']: dem[t]+=1
    print("팀 수요:", dict(dem.most_common()))
    json.dump({'apps':apps,'diag':diag}, open('val_apps.json','w'), ensure_ascii=False)
