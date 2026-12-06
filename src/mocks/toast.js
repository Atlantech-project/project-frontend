import { toastItems } from '@/composables/useToast'

/** Everything the toasts say right now (title and message), for assertions. */
export function toastText() {
  return toastItems()
    .map((item) => [item.title, item.message].filter(Boolean).join(' '))
    .join('\n')
}
