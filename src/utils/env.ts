/**
 * 获取环境变量
 * @returns dev 开发环境| test 测试环境| pre 预发环境| prod 生产环境
 */
function getEnv() {
  return import.meta.env.VITE_APP_ENV
}

export { getEnv }
