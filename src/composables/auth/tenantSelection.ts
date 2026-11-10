/** 按接口返回顺序选择首个可用租户，禁用状态与下拉选项保持一致 */
export function getDefaultTenantId(tenants: readonly { id: string, forbidden?: number }[]): string {
  return tenants.find(tenant => tenant.forbidden !== 1)?.id || ''
}
