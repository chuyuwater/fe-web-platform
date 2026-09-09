/**
 * 向待办 relateLink 追加查询参数（兼容 hash 内外 query）
 */
export function appendRelateLinkQuery(
  link: string,
  params: Record<string, string | undefined | null>,
): string {
  const entries = Object.entries(params).filter(
    ([, v]) => v != null && String(v).trim() !== '',
  ) as [string, string][]
  if (!entries.length)
    return link

  const apply = (search: string) => {
    const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    for (const [k, v] of entries)
      sp.set(k, String(v).trim())
    const q = sp.toString()
    return q ? `?${q}` : ''
  }

  const hashIndex = link.indexOf('#')
  if (hashIndex >= 0) {
    const before = link.slice(0, hashIndex)
    const hash = link.slice(hashIndex + 1)
    const hq = hash.indexOf('?')
    const hashPath = hq >= 0 ? hash.slice(0, hq) : hash
    const hashSearch = hq >= 0 ? hash.slice(hq) : ''
    const beforeQ = before.indexOf('?')
    if (beforeQ >= 0) {
      const beforePath = before.slice(0, beforeQ)
      return `${beforePath}${apply(before.slice(beforeQ))}#${hashPath}${apply(hashSearch)}`
    }
    return `${before}#${hashPath}${apply(hashSearch)}`
  }

  const q = link.indexOf('?')
  if (q >= 0)
    return `${link.slice(0, q)}${apply(link.slice(q))}`
  return `${link}${apply('')}`
}
