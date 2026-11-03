import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import { archiveMessage, disconnectMailAccount, fetchInbox, fetchMessage, markMessageRead } from './mailApi'
import { withoutMessage, withReadState, type Inbox, type MailAccount, type MailItem } from './mailLogic'

export function useMailAccounts() {
  return useQuery({
    queryKey: queryKeys.mailAccounts,
    queryFn: async () =>
      unwrap(
        await supabase.from('mail_accounts').select('id, provider, email, status, last_error, connected_at').order('connected_at'),
      ) as MailAccount[],
  })
}

/** Latest inbox messages of every connected account (read live; the list is cached for offline use). */
export function useInbox(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.mailInbox, queryFn: fetchInbox, enabled, staleTime: 60_000 })
}

/** One message's text. Bodies are not written to the offline cache. */
export function useMailMessage(item: MailItem | null) {
  return useQuery({
    queryKey: [...queryKeys.mailMessage, item?.account_id, item?.id],
    queryFn: () => fetchMessage(item!.account_id, item!.id),
    enabled: item !== null,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    meta: { persist: false },
  })
}

export interface MessageVars {
  accountId: string
  messageId: string
}

interface InboxSnapshot {
  previous: Inbox | undefined
}

export const useMarkRead = () =>
  useMutation<unknown, Error, MessageVars & { read: boolean }, InboxSnapshot>({ mutationKey: mutationKeys.mailMarkRead })
export const useArchiveMail = () => useMutation<unknown, Error, MessageVars, InboxSnapshot>({ mutationKey: mutationKeys.mailArchive })
export const useDisconnectMail = () => useMutation<unknown, Error, { accountId: string }>({ mutationKey: mutationKeys.mailDisconnect })

export function registerMailMutations(qc: QueryClient) {
  const optimistic = async (update: (inbox: Inbox) => Inbox): Promise<InboxSnapshot> => {
    await qc.cancelQueries({ queryKey: queryKeys.mailInbox })
    const previous = qc.getQueryData<Inbox>(queryKeys.mailInbox)
    if (previous) qc.setQueryData<Inbox>(queryKeys.mailInbox, update(previous))
    return { previous }
  }
  const rollback = (_e: Error, _v: unknown, ctx?: InboxSnapshot) => {
    if (ctx?.previous) qc.setQueryData(queryKeys.mailInbox, ctx.previous)
  }

  qc.setMutationDefaults(mutationKeys.mailMarkRead, {
    mutationFn: ({ accountId, messageId, read }: MessageVars & { read: boolean }) => markMessageRead(accountId, messageId, read),
    onMutate: ({ accountId, messageId, read }: MessageVars & { read: boolean }) =>
      optimistic((inbox) => withReadState(inbox, accountId, messageId, read)),
    onError: rollback,
  })

  qc.setMutationDefaults(mutationKeys.mailArchive, {
    mutationFn: ({ accountId, messageId }: MessageVars) => archiveMessage(accountId, messageId),
    onMutate: ({ accountId, messageId }: MessageVars) => optimistic((inbox) => withoutMessage(inbox, accountId, messageId)),
    onError: rollback,
    // the next page may bring a message that was below the 25 shown
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.mailInbox }),
  })

  qc.setMutationDefaults(mutationKeys.mailDisconnect, {
    mutationFn: ({ accountId }: { accountId: string }) => disconnectMailAccount(accountId),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.mailAccounts })
      void qc.invalidateQueries({ queryKey: queryKeys.mailInbox })
    },
  })
}
