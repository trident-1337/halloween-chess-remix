import { createClient } from '@blinkdotnew/sdk'

export const blink = createClient({
  projectId: import.meta.env.VITE_BLINK_PROJECT_ID || 'halloween-chess-l2h6n1tm',
  publishableKey: import.meta.env.VITE_BLINK_PUBLISHABLE_KEY || 'blnk_pk_fgLWc7w6OLiVfvNDka8Q2KSUkzuW7SRa',
  authRequired: false,
  auth: { mode: 'managed' },
})
