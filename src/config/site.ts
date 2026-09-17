/**
 * 站点（租户）品牌定制配置
 *
 * 各租户通过构建 mode 覆盖，例如 --mode prod.shuifa 会加载 .env.prod.shuifa；
 * 未配置时一律回退为楚禹数字平台的默认值，默认构建行为零变化。
 *
 * 新增一个租户只需三步（无需改动业务代码）：
 * 1. 素材放 public/<tenant>/（login-bg.png、logo-badge.png、login-banner.png）
 * 2. 新增 .env.prod.<tenant> 覆盖 VITE_APP_TITLE / VITE_LOGIN_BG / VITE_LOGIN_LOGO / VITE_LOGIN_BANNER
 *    （可选覆盖 VITE_LOGIN_ACCOUNT_TYPES / VITE_LOGIN_SHOW_FIRST_LOGIN 裁剪登录方式与入口）
 * 3. package.json 增加 dev:<tenant> / build:<tenant>（CI 打 tag vX.Y.Z-<tenant> 会自动命中 build:<tenant>）
 */

/** 站点标题（index.html 的 <title> 与登录页系统标题图 alt） */
export const APP_TITLE: string = import.meta.env.VITE_APP_TITLE || '楚禹数字平台'

/**
 * 登录页皮肤：决定右侧登录区的版式（'default' 为楚禹默认的右侧全高面板；
 * 'shuifa' 为居中式白色卡片 + 控件左侧标签行式表单），样式见 src/styles/tenants/shuifa.less
 */
export const LOGIN_SKIN: string = import.meta.env.VITE_LOGIN_SKIN || 'default'

/** 登录页背景图 */
export const LOGIN_BG: string = import.meta.env.VITE_LOGIN_BG || '/login-bg.png'

/** 登录页左上角公司 Logo */
export const LOGIN_LOGO: string = import.meta.env.VITE_LOGIN_LOGO || '/logo-badge.png'

/** 登录页系统标题图 */
export const LOGIN_BANNER: string = import.meta.env.VITE_LOGIN_BANNER || '/login-banner.png'

/** 账号类型 value -> 展示文案 */
const ACCOUNT_TYPE_LABELS = {
  account: '用户账号',
  phone: '手机号',
  email: '邮箱',
} as const

type AccountType = keyof typeof ACCOUNT_TYPE_LABELS

/** 登录页可选的账号类型，默认全部开放，租户可用逗号分隔裁剪（如 phone,account） */
export const LOGIN_ACCOUNT_TYPES: { value: AccountType, label: string }[] = (import.meta.env.VITE_LOGIN_ACCOUNT_TYPES || 'phone,account,email')
  .split(',')
  .map((v: string) => v.trim())
  .filter((v: string): v is AccountType => v in ACCOUNT_TYPE_LABELS)
  .map(v => ({ value: v, label: ACCOUNT_TYPE_LABELS[v] }))

/** 是否展示「首次登录」入口，默认展示，租户可置 false 关闭 */
export const LOGIN_SHOW_FIRST_LOGIN: boolean = import.meta.env.VITE_LOGIN_SHOW_FIRST_LOGIN !== 'false'
