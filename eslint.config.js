import antfu from '@antfu/eslint-config'

export default antfu({
  vue: true,
  typescript: true,
  test: false, // 测试使用Node内置运行器
  stylistic: {
    indent: 2,
    quotes: 'single',
  },
  ignores: [
    'dist',
    'node_modules',
  ],
  rules: {
    'no-console': 'off', // 允许使用 console
  },
})
