import type { HTMLMotionProps } from 'motion/react'

export const pageMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.18, ease: 'easeOut' },
} satisfies HTMLMotionProps<'div'>

export const panelMotion = {
  initial: { opacity: 0, x: 12 },
  animate: { opacity: 1, x: 0 },
  transition: { duration: 0.2, ease: 'easeOut' },
} satisfies HTMLMotionProps<'article'>

export const listItemMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.16, ease: 'easeOut' },
} satisfies HTMLMotionProps<'div'>
