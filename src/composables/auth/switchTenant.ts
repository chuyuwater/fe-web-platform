/**
 * 切换租户相关纯逻辑。
 *
 * 说明：切换租户复用现有密码登录接口，因此需要按当前用户身份查询其可访问的租户，
 * 并排除当前所在租户。这里只做无副作用的纯计算，便于单元测试。
 */

export interface SwitchTenantLike {
  id: string
  nameCn: string
  forbidden?: number
}

/** 当前用户可用于查询租户与登录的身份标识 */
export interface SwitchIdentity {
  account?: string
  phone?: string
  email?: string
}

export type SwitchIdentityField = 'phone' | 'account' | 'email'

export interface ResolvedSwitchIdentity {
  field: SwitchIdentityField
  value: string
}

/**
 * 过滤出可切换的目标租户：排除当前租户，保留禁用租户便于在弹窗中展示并禁用选择。
 */
export function filterSwitchableTenants<T extends SwitchTenantLike>(
  tenants: readonly T[],
  currentTenantId?: string | null,
): T[] {
  const current = currentTenantId ?? ''
  return tenants.filter(tenant => tenant.id !== current)
}

/**
 * 是否存在可切换目标：排除当前租户后，至少存在一个未禁用租户。
 */
export function hasSwitchableTenant(
  tenants: readonly SwitchTenantLike[],
  currentTenantId?: string | null,
): boolean {
  return filterSwitchableTenants(tenants, currentTenantId)
    .some(tenant => (tenant.forbidden ?? 0) !== 1)
}

/**
 * 解析用于登录与租户查询的身份字段与取值：优先手机号（同一人跨租户通常一致），
 * 其次账号，再次邮箱；均缺失时返回 null。
 */
export function resolveSwitchIdentity(identity: SwitchIdentity): ResolvedSwitchIdentity | null {
  const phone = identity.phone?.trim()
  if (phone)
    return { field: 'phone', value: phone }
  const account = identity.account?.trim()
  if (account)
    return { field: 'account', value: account }
  const email = identity.email?.trim()
  if (email)
    return { field: 'email', value: email }
  return null
}
