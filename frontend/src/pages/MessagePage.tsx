import { useQuery } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Link, useParams } from 'react-router'
import { api } from '../api'
import { MessagePreview } from '../components/MessagePreview'
import { pageMotion } from '../utils/motion'

export function MessagePage() {
  const accountId = Number(useParams().accountId)
  const messageId = Number(useParams().messageId)
  const message = useQuery({
    queryKey: ['message', accountId, messageId],
    queryFn: () => api.message(accountId, messageId),
    enabled: Number.isFinite(accountId) && Number.isFinite(messageId),
  })

  return (
    <motion.div className="page-stack" {...pageMotion}>
      <Link className="back-link" to={`/accounts/${accountId}`}>返回邮箱</Link>
      {message.data?.message ? <MessagePreview message={message.data.message} /> : <div className="empty-card">正在加载邮件。</div>}
    </motion.div>
  )
}
