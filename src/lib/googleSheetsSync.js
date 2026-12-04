import { supabase } from './supabase.js'

async function invokeSync(body) {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env file.')
  }

  const { data, error } = await supabase.functions.invoke('sync-google-sheets', { body })
  if (error) {
    let message = error.message
    if (error.context instanceof Response) {
      try {
        const responseBody = await error.context.clone().json()
        if (typeof responseBody?.error === 'string') message = responseBody.error
      } catch {
        // Keep the Functions SDK message when the response is not JSON.
      }
    }
    throw new Error(message)
  }
  if (data?.synced !== true) {
    throw new Error('Google Sheets did not confirm the sync.')
  }
  return data
}

export function syncRecordsToGoogleSheets(records) {
  return invokeSync({ records })
}

export function syncAllRecordsToGoogleSheets() {
  return invokeSync({ fullSync: true })
}

export function notifyGoogleSheetsSyncFailure(toast, recordLabel, error) {
  const message = error instanceof Error ? error.message : 'Please try again.'
  toast.error(
    `${recordLabel} was saved in Supabase, but Google Sheets could not be updated: ${message}`,
  )
}
