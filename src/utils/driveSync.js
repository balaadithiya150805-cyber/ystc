const driveSyncUrl = import.meta.env.VITE_DRIVE_SYNC_URL?.trim() ?? ''
const driveSyncSecret = import.meta.env.VITE_DRIVE_SYNC_SECRET?.trim() ?? ''

export function isDriveSyncConfigured() {
  return Boolean(driveSyncUrl && driveSyncSecret)
}

export async function syncStudentsToDrive(studentsList) {
  if (!isDriveSyncConfigured()) {
    return { skipped: true }
  }

  const response = await fetch(driveSyncUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      secret: driveSyncSecret,
      students: studentsList,
    }),
  })

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('Google Drive sync returned an invalid JSON response.')
  }

  if (!response.ok || !data?.ok) {
    throw new Error(
      data?.error ||
        `Google Drive sync failed${response.status ? ` (HTTP ${response.status})` : ''}.`,
    )
  }

  return {
    ok: true,
    fileUrl: data.fileUrl,
    count: data.count,
  }
}
