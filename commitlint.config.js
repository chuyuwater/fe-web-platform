export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // type 类型定义
    'type-enum': [
      2,
      'always',
      [
        'feat', // 新功能
        'fix', // 修复bug
        'docs', // 文档更新
        'style', // 代码格式调整（不影响代码运行的变动）
        'refactor', // 重构代码（既不是新增功能，也不是修改bug的代码变动）
        'perf', // 性能优化
        'test', // 测试相关
        'build', // 构建相关
        'ci', // CI 配置相关
        'chore', // 其他修改（不修改 src 或测试文件）
        'revert', // 回滚 commit
      ],
    ],
    // type 不能为空
    'type-empty': [2, 'never'],
    // subject 不能为空
    'subject-empty': [2, 'never'],
    // subject 不需要以句号结尾
    'subject-full-stop': [0, 'never'],
    // subject 大小写不做校验
    'subject-case': [0, 'never'],
  },
}
