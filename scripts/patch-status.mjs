// 幂等补丁：只按行内容替换 app/api/status/route.ts 两处，不覆盖全文
// 用法：在仓库根目录运行  node scripts/patch-status.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const f = 'app/api/status/route.ts'
if (!existsSync(f)) {
  console.error('找不到 ' + f + '，请在仓库根目录运行')
  process.exit(1)
}
let s = readFileSync(f, 'utf8')
let n = 0

// A: scheduled-maintenances 404 当空数组，不记进 errors（maints 本就 fallback 成 []）
const A_OLD = "if (mt.status === 'rejected') errors.push(`maintenances: ${mt.reason}`)"
const A_NEW = "if (mt.status === 'rejected' && !/404/.test(String(mt.reason))) errors.push(`maintenances: ${mt.reason}`)"
if (s.includes(A_OLD)) {
  s = s.replace(A_OLD, A_NEW)
  n++
} else if (!s.includes(A_NEW)) {
  console.error('A 段没匹配上：把 app/api/status/route.ts 全文贴出来')
  process.exit(2)
}

// B1: 只在「不是全 unknown」时写快照；全灰/空数组不占 5 分钟窗口，下次请求立刻重抓
const B1 = /^([ \t]*)snapshot = \{ at: Date\.now\(\), body \}[ \t]*$/m
const b1count = (s.match(new RegExp(B1.source, 'gm')) || []).length
if (b1count === 1) {
  s = s.replace(B1, (_m, i) =>
    `${i}const svc = JSON.parse(body).services as Array<{ status?: string }>\n` +
    `${i}const allUnknown = svc.length === 0 || svc.every(s => s.status === 'unknown')\n` +
    `${i}if (!allUnknown) snapshot = { at: Date.now(), body }`)
  n++
} else if (b1count > 1) {
  console.error('snapshot 行出现 ' + b1count + ' 次，先贴全文再改')
  process.exit(2)
}

// B2: tag 标出全灰，便于自查（与原 return 同一个 .then 块，作用域一致）
const B2 = /^([ \t]*)return \{ body, tag: tagOnOk \}[ \t]*$/m
const b2count = (s.match(new RegExp(B2.source, 'gm')) || []).length
if (b2count === 1) {
  s = s.replace(B2, (_m, i) => `${i}return { body, tag: allUnknown ? 'PROBE-FAILED' : tagOnOk }`)
  n++
} else if (b2count > 1) {
  console.error('return tag 行出现 ' + b2count + ' 次，先贴全文再改')
  process.exit(2)
}

if (n === 0) {
  console.log('已是新版，没改动')
} else {
  writeFileSync(f, s)
  console.log('改了 ' + n + ' 处：全灰不占缓存 / 维护端点 404 当空')
}
