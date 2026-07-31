/* 화면이 부르는 내보내기 입구. 표를 만드는 일은 core/report, 파일로 떨구는 일은 io/download 가 한다.
   여기서는 둘을 잇고 마스킹·Webex 링크 같은 화면 상태만 넘긴다. */
import type { Block, Result } from '@/core/schedule'
import {
  applicantNoticeRows, blockFilename, blockRows, interviewerNoticeRows, moveRows,
  noticeFilename, scheduleFilename, scheduleRows, type DiffLike, type ReportOptions,
} from '@/core/report'
import { downloadCsv } from '@/io/download'
import { nameOf } from './mask'
import { linkOf, type WebexLinks } from './webex'
import type { MoveRow } from './useManual'

const opts = (links: WebexLinks, masked: boolean): ReportOptions => ({
  nameOf: n => nameOf(n, masked),
  linkOf: room => linkOf(links, room),
  masked,
})

/** 배정 결과 — 지원자 1명 1행 */
export function exportSchedule(res: Result, blocks: Block[], links: WebexLinks, masked: boolean) {
  downloadCsv(scheduleFilename(res), scheduleRows(res, blocks, opts(links, masked)))
}

/** 블록 단위 — 면접위원에게 나가는 형태 */
export function exportBlocks(res: Result, blocks: Block[], links: WebexLinks, masked: boolean) {
  downloadCsv(blockFilename(res), blockRows(res, blocks, opts(links, masked)))
}

/** 수동 이동 로그 */
export function exportMoves(moves: MoveRow[]) {
  downloadCsv('moves.csv', moveRows(moves))
}

/** 재통보 명단 — 메일에 그대로 붙일 수 있게 지원자용/면접관용을 나눠 낸다 (A-6) */
export function exportNotice(
  who: '지원자' | '면접관',
  res: Result,
  diff: DiffLike,
  links: WebexLinks,
  masked: boolean,
) {
  const o = opts(links, masked)
  const rows = who === '지원자' ? applicantNoticeRows(res, diff, o) : interviewerNoticeRows(res, diff, o)
  downloadCsv(noticeFilename(res, who), rows)
}
