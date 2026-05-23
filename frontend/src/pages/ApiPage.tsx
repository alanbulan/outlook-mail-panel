import { motion } from 'motion/react'
import { getAuthToken } from '../stores/authStore'
import { pageMotion } from '../utils/motion'

const ENDPOINTS = [
  { method: 'GET', path: '/api/accounts', desc: '读取已导入账号和真实未读数' },
  { method: 'GET', path: '/api/accounts/:accountId/messages?limit=30&offset=0', desc: '读取账号邮件列表' },
  { method: 'GET', path: '/api/accounts/:accountId/messages/:messageId', desc: '读取单封邮件正文' },
  { method: 'POST', path: '/api/accounts/:accountId/messages/:messageId/read', desc: '标记邮件为已读' },
  { method: 'POST', path: '/api/accounts/:accountId/messages/:messageId/unread', desc: '标记邮件为未读' },
  { method: 'POST', path: '/api/accounts/:accountId/sync', desc: '同步单个邮箱' },
  { method: 'POST', path: '/api/import/accounts', desc: '批量导入卡密文本' },
  { method: 'GET', path: '/api/import/batches/:id', desc: '读取导入批次明细' },
]

export function ApiPage() {
  const token = getAuthToken() ?? ''

  return (
    <motion.div className="page-stack" {...pageMotion}>
      <section className="page-header">
        <div>
          <span className="eyebrow">对外调用</span>
          <h1>API</h1>
          <p className="muted">这些接口当前已经接入 Worker，可被脚本或服务端程序用 Bearer Token 调用。</p>
        </div>
      </section>

      <section className="panel-card api-panel">
        <h2>鉴权</h2>
        <p className="muted">使用登录后拿到的管理员 JWT。服务端调用时放在 Authorization 请求头里。</p>
        <pre className="api-code">Authorization: Bearer {token ? maskToken(token) : '<登录后显示当前 token>'}</pre>
        {token && <button className="secondary-button" onClick={() => navigator.clipboard.writeText(token)}>复制当前 Token</button>}
      </section>

      <section className="panel-card api-panel">
        <h2>可用接口</h2>
        <div className="api-endpoint-list">
          {ENDPOINTS.map((endpoint) => (
            <div key={`${endpoint.method}-${endpoint.path}`} className="api-endpoint-row">
              <span className={`api-method method-${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>
              <code>{endpoint.path}</code>
              <p>{endpoint.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-card api-panel">
        <h2>导入示例</h2>
        <pre className="api-code">{`curl -X POST http://127.0.0.1:8787/api/import/accounts \\
  -H "Authorization: Bearer <token>" \\
  -H "Content-Type: application/json" \\
  -d '{"raw":"邮箱----密码----client_id----refresh_token","source":"paste"}'`}</pre>
      </section>
    </motion.div>
  )
}

function maskToken(token: string) {
  if (token.length <= 18) return token
  return `${token.slice(0, 10)}…${token.slice(-8)}`
}
