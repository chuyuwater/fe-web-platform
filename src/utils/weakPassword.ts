/**
 * 弱密码校验（基于 zxcvbn-ts）
 *
 * 使用 @zxcvbn-ts/core 对密码做强度估算，评分 < 3 视为弱密码；
 * 额外支持构建时注入的黑名单（VITE_WEAK_PASSWORD_BLACKLIST，
 * CI/部署侧以密钥形式填充真实值，逗号分隔），黑名单词会作为
 * userInputs 参与 zxcvbn 评分，命中即显著降分。
 */
import { ZxcvbnFactory } from '@zxcvbn-ts/core'
import { adjacencyGraphs, dictionary } from '@zxcvbn-ts/language-common'

/** 评分阈值：0-4 分，低于 2 视为弱密码（0-1 为常见可猜测密码） */
const MIN_SCORE = 2

const secretList = import.meta.env.VITE_WEAK_PASSWORD_BLACKLIST || ''

/** 注入的黑名单词作为 userInputs 参与 zxcvbn 评分 */
const userInputWords = secretList
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)

const zxcvbn = new ZxcvbnFactory({
  dictionary,
  graphs: adjacencyGraphs,
})

/** 校验密码强度；弱密码返回提示文案，否则返回 null */
export function checkWeakPassword(pwd: string): string | null {
  if (!pwd) {
    return null
  }
  const { score, feedback } = zxcvbn.check(pwd, userInputWords)
  if (score >= MIN_SCORE) {
    return null
  }
  const suggestion = feedback.suggestions?.[0]
  return suggestion || '密码强度过低，请使用更长、更复杂的密码'
}
