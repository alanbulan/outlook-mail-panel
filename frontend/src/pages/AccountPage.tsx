import { ChangeEvent, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { api } from '../api'
import { AccountList } from '../components/AccountList'
import { pageMotion } from '../utils/motion'

export function AccountPage() {
  const [rawText, setRawText] = useState('')
  const [fileMode, setFileMode] = useState(false)
  const [openBatchId, setOpenBatchId] = useState<number | null>(null)
  const queryClient = useQueryClient()
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api.accounts() })
  const batches = useQuery({ queryKey: ['import-batches'], queryFn: () => api.importBatches() })
  const batchDetail = useQuery({
    queryKey: ['import-batch', openBatchId],
    queryFn: () => api.importBatch(openBatchId!),
    enabled: openBatchId !== null,
  })
  const preview = useMemo(() => parsePreview(rawText), [rawText])
  const importMutation = useMutation({
    mutationFn: () => api.importRawAccounts(rawText, fileMode ? 'file' : 'paste'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
      queryClient.invalidateQueries({ queryKey: ['import-batches'] })
    },
  })

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setFileMode(true)
    setRawText(await file.text())
  }

  return (
    <motion.div className="page-grid" {...pageMotion}>
      <section className="page-header span-2">
        <div>
          <span className="eyebrow">导入即用</span>
          <h1>批量接管 Outlook / Hotmail</h1>
          <p className="muted">粘贴卡密文本，系统会用 client_id 和令牌申请 Graph 访问令牌，再调用邮箱 API。</p>
        </div>
      </section>
      <section className="panel-card import-panel">
        <h2>批量导入</h2>
        <p className="muted">卡密格式：邮箱----密码----client_id----令牌。默认令牌多为 IMAP 权限，后端会优先带 scope=https://graph.microsoft.com/.default 申请 Graph 访问令牌。</p>
        <textarea value={rawText} onChange={(event) => { setFileMode(false); setRawText(event.target.value) }} placeholder="邮箱----密码----client_id----令牌" />
        <label className="file-drop">
          上传 .txt 或 .csv 文件
          <input type="file" accept=".txt,.csv,text/plain,text/csv" onChange={readFile} />
        </label>
        <div className="import-summary">
          <span>{preview.valid.length} 条可导入</span>
          <span>{preview.invalid} 条格式错误</span>
        </div>
        <div className="preview-list">
          {preview.valid.slice(0, 8).map((entry) => (
            <div key={`${entry.email}-${entry.clientId}`}>
              <strong>{entry.email}</strong>
              <span>{maskSecret(entry.refreshToken)}</span>
            </div>
          ))}
        </div>
        <div className="action-row action-row-right">
          <button className="primary-button wide-button" disabled={!preview.valid.length || importMutation.isPending} onClick={() => importMutation.mutate()}>
            {importMutation.isPending ? '正在导入并同步' : '导入并同步账号'}
          </button>
        </div>
        {importMutation.error instanceof Error && <div className="form-error">{importMutation.error.message}</div>}
      </section>
      <section className="panel-card">
        <h2>已接入账号</h2>
        <AccountList accounts={accounts.data?.accounts ?? []} />
      </section>
      <section className="panel-card span-2">
        <h2>最近导入结果</h2>
        <div className="import-log-list">
          {(batches.data?.batches ?? []).map((batch) => {
            const isOpen = openBatchId === batch.id
            const items = isOpen ? batchDetail.data?.items ?? [] : []
            return (
              <article key={batch.id} className={`import-log-card ${isOpen ? 'open' : ''}`}>
                <button className="import-log-summary" onClick={() => setOpenBatchId(isOpen ? null : batch.id)}>
                  <span>
                    <strong>批次 {batch.id}</strong>
                    <small>{formatSource(batch.source)} · {formatDateTime(batch.created_at)}</small>
                  </span>
                  <span className="import-log-metrics">
                    <b>{formatBatchStatus(batch.status)}</b>
                    <small>总数 {batch.total_count}</small>
                    <small className="success-text">成功 {batch.success_count}</small>
                    <small className={batch.failed_count ? 'danger-text' : ''}>失败 {batch.failed_count}</small>
                  </span>
                </button>
                {isOpen && (
                  <div className="import-log-detail">
                    {batchDetail.isFetching && <div className="empty-card compact-empty">正在读取批次明细。</div>}
                    {!batchDetail.isFetching && !items.length && <div className="empty-card compact-empty">这个批次没有明细记录。</div>}
                    {items.map((item) => (
                      <div key={item.id} className={`import-item-row status-${item.status.replaceAll('_', '-')}`}>
                        <div>
                          <strong>{item.email}</strong>
                          <small>{formatDateTime(item.created_at)}</small>
                        </div>
                        <span>{formatImportStatus(item.status)}</span>
                        <p>{item.error || (item.created_account_id ? `已创建账号 #${item.created_account_id}` : '已处理')}</p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </section>
    </motion.div>
  )
}

type PreviewEntry = { email: string; clientId: string; refreshToken: string }

function parsePreview(text: string): { valid: PreviewEntry[]; invalid: number } {
  let invalid = 0
  const valid: PreviewEntry[] = []

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const parts = trimmed.split('----')
    if (parts.length !== 4) {
      invalid += 1
      continue
    }
    const [email, , clientId, refreshToken] = parts.map((part) => part.trim())
    if (!email || !clientId || !refreshToken || !email.includes('@')) {
      invalid += 1
      continue
    }
    valid.push({ email, clientId, refreshToken })
  }

  return { valid, invalid }
}

function maskSecret(value: string) {
  if (value.length <= 12) return '已隐藏'
  return `${value.slice(0, 4)}••••${value.slice(-4)}`
}

function formatBatchStatus(status: string) {
  if (status === 'completed') return '已完成'
  if (status === 'running') return '处理中'
  if (status === 'sync_pending') return '待同步'
  if (status === 'failed') return '失败'
  if (status === 'success') return '成功'
  return status
}

function formatImportStatus(status: string) {
  if (status === 'success') return '导入成功'
  if (status === 'sync_pending') return '已入库，待同步'
  if (status === 'failed') return '导入失败'
  if (status === 'invalid_import') return '格式错误'
  return formatBatchStatus(status)
}

function formatSource(source: string) {
  if (source === 'file') return '文件导入'
  if (source === 'paste') return '粘贴导入'
  return source
}

function formatDateTime(value: string | null) {
  if (!value) return '未知时间'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}
