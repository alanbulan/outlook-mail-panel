import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { api } from '../api'
import { pageMotion } from '../utils/motion'

export function SettingsPage() {
  const runtime = useQuery({ queryKey: ['runtime-settings'], queryFn: () => api.runtimeSettings() })
  const config = runtime.data?.config
  const stats = runtime.data?.stats

  return (
    <motion.div className="page-stack" {...pageMotion}>
      <section className="page-header">
        <div>
          <span className="eyebrow">运行配置</span>
          <h1>设置</h1>
          <p className="muted">这里只展示当前真正生效的 Worker 配置、同步限制和数据统计。</p>
        </div>
      </section>

      <section className="settings-grid">
        <div className="panel-card settings-card">
          <h2>同步限制</h2>
          <SettingRow label="每页同步数量" value={config?.syncPageSize} />
          <SettingRow label="单账号最大同步邮件" value={config?.syncMaxMessagesPerAccount} />
          <SettingRow label="单批最大导入行数" value={config?.importMaxLines} />
        </div>

        <div className="panel-card settings-card">
          <h2>Microsoft 配置</h2>
          <SettingRow label="租户" value={config?.microsoftTenant} />
          <SettingRow label="Client ID" value={config?.microsoftClientConfigured ? '已配置' : '未配置'} tone={config?.microsoftClientConfigured ? 'ok' : 'warn'} />
          <SettingRow label="Client Secret" value={config?.microsoftClientSecretConfigured ? '已配置' : '未配置'} tone={config?.microsoftClientSecretConfigured ? 'ok' : 'muted'} />
          <SettingRow label="回调地址" value={config?.microsoftRedirectUri} wide />
        </div>

        <div className="panel-card settings-card">
          <h2>安全</h2>
          <SettingRow label="生产密码哈希" value={config?.adminPasswordHashConfigured ? '已配置' : '未配置'} tone={config?.adminPasswordHashConfigured ? 'ok' : 'warn'} />
          <SettingRow label="本地开发密码" value={config?.devPasswordEnabled ? '启用' : '未启用'} tone={config?.devPasswordEnabled ? 'warn' : 'ok'} />
          <SettingRow label="允许前端源" value={config?.appOrigin} wide />
        </div>

        <div className="panel-card settings-card">
          <h2>数据统计</h2>
          <SettingRow label="账号总数" value={stats?.totalAccounts} />
          <SettingRow label="Graph 账号" value={stats?.graphAccounts} />
          <SettingRow label="IMAP 账号" value={stats?.imapAccounts} />
          <SettingRow label="同步异常账号" value={stats?.syncErrorAccounts} tone={stats?.syncErrorAccounts ? 'warn' : 'ok'} />
          <SettingRow label="需重新认证账号" value={stats?.reauthRequiredAccounts} tone={stats?.reauthRequiredAccounts ? 'warn' : 'ok'} />
          <SettingRow label="邮件总数" value={stats?.totalMessages} />
          <SettingRow label="未读邮件" value={stats?.unreadMessages} />
        </div>
      </section>
    </motion.div>
  )
}

function SettingRow({ label, value, tone = 'normal', wide = false }: { label: string; value?: string | number; tone?: 'normal' | 'ok' | 'warn' | 'muted'; wide?: boolean }) {
  return (
    <div className={`setting-row ${wide ? 'wide' : ''}`}>
      <span>{label}</span>
      <strong className={`setting-value tone-${tone}`}>{value ?? '读取中'}</strong>
    </div>
  )
}
