import { KeyboardEvent, MouseEvent } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import type { MessageSummary } from '../api'
import { listItemMotion } from '../utils/motion'

type Props = {
  messages: MessageSummary[]
  selectedId?: number | null
  onSelect?: (message: MessageSummary) => void
}

export function MessageList({ messages, selectedId, onSelect }: Props) {
  if (!messages.length) return <div className="empty-card">还没有同步到邮件。</div>

  return (
    <div className="message-list">
      {messages.map((message, index) => (
        <motion.div key={message.id} {...listItemMotion} transition={{ ...listItemMotion.transition, delay: index * 0.018 }}>
          {onSelect ? (
            <div
              className={`message-row message-row-button ${selectedId === message.id ? 'selected' : ''} ${message.is_read ? 'is-read' : 'is-unread'}`}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(message)}
              onKeyDown={(event) => selectWithKeyboard(event, () => onSelect(message))}
            >
              <MessageRowContent message={message} />
            </div>
          ) : (
            <Link className="message-row" to={`/accounts/${message.account_id}/messages/${message.id}`}>
              <MessageRowContent message={message} />
            </Link>
          )}
        </motion.div>
      ))}
    </div>
  )
}

function MessageRowContent({ message }: { message: MessageSummary }) {
  const code = extractVerificationCode(`${message.subject}\n${message.preview}`)

  return (
    <>
      <div className="message-row-top">
        <strong>{!message.is_read && <i className="unread-dot" />} {message.sender_name || message.sender_email || '未知发件人'}</strong>
        <time>{formatDate(message.received_at ?? message.sent_at)}</time>
      </div>
      <div className="message-subject">{message.subject || '无主题'}</div>
      <p>{message.preview}</p>
      {code && (
        <div className="message-row-actions">
          <CopyCodeButton code={code} />
        </div>
      )}
    </>
  )
}

function CopyCodeButton({ code }: { code: string }) {
  async function copy(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    await navigator.clipboard.writeText(code)
  }

  return <button className="copy-code-button" onClick={copy}>复制验证码 {code}</button>
}

function selectWithKeyboard(event: KeyboardEvent<HTMLDivElement>, select: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  select()
}

function extractVerificationCode(text: string) {
  return text.match(/(?:验证码|代码|code|login code|security code)[^0-9]{0,32}(\d{6})/i)?.[1] ?? text.match(/\b(\d{6})\b/)?.[1] ?? ''
}

function formatDate(value: string | null) {
  if (!value) return ''
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}
