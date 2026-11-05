import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TablesUpdate } from '../../lib/database.types'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import { storagePath, type DocumentRow } from './documentsLogic'

const BUCKET = 'documents'

export function useDocuments() {
  return useQuery({
    queryKey: queryKeys.documents,
    queryFn: async () => unwrap(await supabase.from('documents').select('*').order('name')) as DocumentRow[],
  })
}

/** A short-lived link to open the private file (the bucket is not public). */
export function useDocumentUrl(path: string | null) {
  return useQuery({
    queryKey: [...queryKeys.documentUrl, path],
    enabled: path !== null,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path!, 15 * 60)
      if (error) throw error
      return data.signedUrl
    },
  })
}

export type DocumentFields = Required<Pick<TablesUpdate<'documents'>, 'name' | 'kind' | 'expires_on' | 'remind_days_before' | 'notes'>>

export interface SaveDocumentVars {
  id: string
  isNew: boolean
  fields: DocumentFields
  /** new file to attach (replaces the current one) */
  file?: File | null
  /** drop the current file without attaching another */
  removeFile?: boolean
  /** the file the document has now, to delete it from Storage when replaced or removed */
  currentPath?: string | null
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('not signed in')
  return id
}

async function removeFiles(paths: Array<string | null | undefined>) {
  const keys = paths.filter((p): p is string => Boolean(p))
  if (keys.length) await supabase.storage.from(BUCKET).remove(keys) // best effort: an orphan file only wastes space
}

export function useSaveDocument() {
  const qc = useQueryClient()
  return useMutation({
    // uploading needs a connection: fail at once instead of queueing
    networkMode: 'always',
    mutationFn: async ({ id, isNew, fields, file, removeFile, currentPath }: SaveDocumentVars) => {
      let fileFields: Pick<DocumentRow, 'file_path' | 'file_name' | 'file_type' | 'file_size'> | null = null
      let uploaded: string | null = null
      if (file) {
        const path = storagePath(await currentUserId(), id, file.name)
        // raw bytes (not multipart), so the upload looks the same to the hosted API and the local stand-in
        const { error } = await supabase.storage
          .from(BUCKET)
          .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: true })
        if (error) throw error
        uploaded = path
        fileFields = { file_path: path, file_name: file.name.slice(0, 200), file_type: file.type, file_size: file.size }
      } else if (removeFile) {
        fileFields = { file_path: null, file_name: null, file_type: null, file_size: null }
      }
      const row = { ...fields, ...(fileFields ?? {}) }
      const { error } = isNew
        ? await supabase.from('documents').insert({ id, ...row })
        : await supabase.from('documents').update(row).eq('id', id)
      if (error) {
        if (uploaded && uploaded !== currentPath) await removeFiles([uploaded])
        throw error
      }
      if (fileFields && currentPath && currentPath !== uploaded) await removeFiles([currentPath])
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.documents })
      void qc.invalidateQueries({ queryKey: queryKeys.documentUrl })
      void qc.invalidateQueries({ queryKey: queryKeys.reminders })
    },
  })
}

export function useDeleteDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (doc: Pick<DocumentRow, 'id' | 'file_path'>) => {
      unwrap(await supabase.from('documents').delete().eq('id', doc.id))
      await removeFiles([doc.file_path])
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.documents })
      void qc.invalidateQueries({ queryKey: queryKeys.reminders })
    },
  })
}
