import antfu from '@antfu/eslint-config'

export default antfu({
  vue: true,
  typescript: true,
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
