/* 신청 포털 정적 자산의 캐시 무효화 검사.

   포털은 빌드가 없어 파일이 그대로 서빙된다. 그래서 `index.html` 의 `?v=` 숫자가 유일한
   캐시 무효화 수단인데, **파일을 고치고 그 숫자를 안 올리면 담당자 브라우저가 옛 파일을
   계속 쓴다.** 실제로 두 번 겪었다:

     · styles.css 를 크게 고치고 v 를 안 올려 → 새로 빌드했는데 헤더가 옛 모양으로 보였다
     · storage.js 는 더 나쁘다 — 옛 버전은 IndexedDB 를 v1 로 열어 포털이 통째로 죽는다

   그래서 `?v=` 를 **파일 내용 해시 앞 8자리**로 고정한다. 파일을 고치면 이 검사가 먼저
   깨지고, 실패 메시지가 새로 넣을 값을 그대로 알려 준다. 사람이 기억할 일이 없어진다. */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const PORTAL = path.resolve(import.meta.dirname, '../../../public/portal')
const html = fs.readFileSync(path.join(PORTAL, 'index.html'), 'utf8')

/** index.html 이 참조하는 (파일, ?v=값) 짝 */
const refs = [...html.matchAll(/(?:src|href)="([\w.-]+)\?v=([\w.-]+)"/g)].map(m => ({
  file: m[1],
  version: m[2],
}))

const hashOf = (file: string) =>
  crypto.createHash('sha1').update(fs.readFileSync(path.join(PORTAL, file))).digest('hex').slice(0, 8)

describe('신청 포털 캐시 무효화', () => {
  it('index.html 이 여섯 자산을 모두 버전과 함께 부른다', () => {
    expect(refs.map(r => r.file).sort()).toEqual(
      ['app.js', 'core.js', 'storage.js', 'styles.css', 'tour.js', 'xlsx-lite.js'],
    )
  })

  it.each(refs)('$file 의 ?v= 가 내용과 맞는다', ({ file, version }) => {
    const want = hashOf(file)
    expect(
      version,
      `${file} 을 고쳤으면 index.html 의 ?v=${version} 을 ?v=${want} 로 바꾸세요 — ` +
      '안 그러면 담당자 브라우저가 옛 파일을 계속 씁니다',
    ).toBe(want)
  })

  it('빌드본이 소스와 같다 — dist 가 오래되면 화면이 거짓말을 한다', () => {
    const dist = path.resolve(import.meta.dirname, '../../../dist/portal')
    if (!fs.existsSync(dist)) return                    // 아직 빌드 안 함 — 이 검사는 건너뛴다
    for (const { file } of refs) {
      expect(fs.readFileSync(path.join(dist, file)), `dist/portal/${file}`)
        .toEqual(fs.readFileSync(path.join(PORTAL, file)))
    }
  })
})
