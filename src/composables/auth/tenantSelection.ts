/** 按接口返回顺序选择首个可用租户，禁用状态与下拉选项保持一致 */
export function getDefaultTenantId(tenants: readonly { id: string, forbidden?: number }[]): string {
  return tenants.find(tenant => tenant.forbidden !== 1)?.id || ''
}

/**
 * 该手机号未注册：租户/账号查询已成功完成（loaded=true）且没有任何关联租户。
 *
 * 查询失败（如网络异常）时 loaded 保持 false，不会误判为「未注册」。
 */
export function isPhoneUnregistered(loaded: boolean, tenants: readonly unknown[]): boolean {
  return loaded && tenants.length === 0
}
