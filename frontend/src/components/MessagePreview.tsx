import DOMPurify from 'dompurify'
import { motion } from 'motion/react'
import type { MessageDetail } from '../api'
import { panelMotion } from '../utils/motion'

export function MessagePreview({ message }: { message: MessageDetail }) {
  const html = message.body_html ? DOMPurify.sanitize(message.body_html) : ''

  return (
    <motion.article className="message-preview" {...panelMotion}>
      <header>
        <span>{message.sender_name || message.sender_email}</span>
        <h1>{message.subject || '无主题'}</h1>
        <p>{message.sender_email}</p>
      </header>
      {html ? (
        <div className="mail-body" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <div className="mail-body-text">{normalizeTextBody(message.body_text || message.preview)}</div>
      )}
    </motion.article>
  )
}

function normalizeTextBody(value: string) {
  return value
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
