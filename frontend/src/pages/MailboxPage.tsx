import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { useParams } from 'react-router'
import { api, type MessageSummary } from '../api'
import { MessageList } from '../components/MessageList'
import { MessagePreview } from '../components/MessagePreview'
import { SyncStatus } from '../components/SyncStatus'
import { pageMotion } from '../utils/motion'

export function MailboxPage() {
  const accountId = Number(useParams().accountId)
  const [selectedMessage, setSelectedMessage] = useState<MessageSummary | null>(null)
  const [messageLimit, setMessageLimit] = useState(30)
  const queryClient = useQueryClient()
  const enabled = Number.isFinite(accountId)
  const account = useQuery({ queryKey: ['account', accountId], queryFn: () => api.account(accountId), enabled, refetchInterval: 30_000, refetchIntervalInBackground: false })
  const folders = useQuery({ queryKey: ['folders', accountId], queryFn: () => api.accountFolders(accountId), enabled, refetchInterval: 30_000, refetchIntervalInBackground: false })
  const folderId = folders.data?.folders[0]?.graph_folder_id || ''
  const messages = useQuery({
    queryKey: ['folder-messages', accountId, folderId, messageLimit],
    queryFn: () => api.folderMessages(accountId, folderId, `?limit=${messageLimit}`),
    enabled: enabled && Boolean(folderId),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })
  const detail = useQuery({
    queryKey: ['message', accountId, selectedMessage?.id],
    queryFn: () => api.message(accountId, selectedMessage!.id),
    enabled: enabled && Boolean(selectedMessage?.id),
  })
  const syncAccount = useMutation({
    mutationFn: () => api.syncAccount(accountId),
    onSuccess: () => invalidateMailbox(queryClient, accountId, folderId),
  })
  const autoSync = useQuery({
    queryKey: ['auto-sync-account', accountId],
    queryFn: async () => {
      const result = await api.syncAccount(accountId)
      invalidateMailbox(queryClient, accountId, folderId)
      return result
    },
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false,
  })
  const markRead = useMutation({
    mutationFn: (message: MessageSummary) => api.markMessageRead(accountId, message.id),
    onSuccess: () => invalidateMailbox(queryClient, accountId, folderId),
  })
  useEffect(() => {
    setSelectedMessage(null)
    setMessageLimit(30)
  }, [folderId])

  useEffect(() => {
    if (!selectedMessage && messages.data?.messages[0]) setSelectedMessage(messages.data.messages[0])
  }, [messages.data?.messages, selectedMessage])

  useEffect(() => {
    if (!selectedMessage || selectedMessage.is_read) return
    markRead.mutate(selectedMessage)
    setSelectedMessage({ ...selectedMessage, is_read: 1 })
  }, [selectedMessage])

  const messageCount = messages.data?.messages.length ?? 0
  const canLoadMore = messageCount >= messageLimit

  return (
    <motion.div className="page-stack" {...pageMotion}>
      <section className="page-header">
        <div>
          <span className="eyebrow">邮箱</span>
          <h1 className="mailbox-account-title">{account.data?.account.email ?? '账号'}</h1>
          <div className="mailbox-header-meta">
            {account.data?.account && <SyncStatus account={account.data.account} />}
            <span>{autoSync.isFetching ? '正在自动获取新邮件' : '自动获取已开启'}</span>
          </div>
        </div>
        <div className="action-row action-row-right">
          <button className="secondary-button" onClick={() => syncAccount.mutate()} disabled={syncAccount.isPending || autoSync.isFetching}>{syncAccount.isPending || autoSync.isFetching ? '同步中' : '手动刷新'}</button>
        </div>
      </section>
      <section className="mail-workspace">
        <section className="panel-card mail-list-panel">
          <div className="panel-title-row mailbox-title-row">
            <div>
              <h2>邮件列表</h2>
              <p className="muted">{messageCount} 封已缓存邮件</p>
            </div>
          </div>
          <MessageList messages={messages.data?.messages ?? []} selectedId={selectedMessage?.id} onSelect={setSelectedMessage} />
          {canLoadMore && (
            <button className="load-more-button" onClick={() => setMessageLimit((limit) => limit + 30)} disabled={messages.isFetching}>
              {messages.isFetching ? '加载中' : '加载更多邮件'}
            </button>
          )}
        </section>
        <section className="preview-panel">
          {detail.data?.message ? <MessagePreview message={detail.data.message} /> : <div className="empty-card">选择一封邮件查看正文。</div>}
        </section>
      </section>
    </motion.div>
  )
}

function invalidateMailbox(queryClient: ReturnType<typeof useQueryClient>, accountId: number, folderId: string) {
  queryClient.invalidateQueries({ queryKey: ['account', accountId] })
  queryClient.invalidateQueries({ queryKey: ['accounts'] })
  queryClient.invalidateQueries({ queryKey: ['folders', accountId] })
  queryClient.invalidateQueries({ queryKey: ['folder-messages', accountId, folderId] })
  queryClient.invalidateQueries({ queryKey: ['messages'] })
}
