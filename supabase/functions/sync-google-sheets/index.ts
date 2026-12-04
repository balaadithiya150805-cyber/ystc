import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

const spreadsheetApi = 'https://sheets.googleapis.com/v4/spreadsheets'
const tabName = 'Records'
const headers = [
  'Record Key',
  'Record Type',
  'Month',
  'Date',
  'Student ID',
  'Student Name',
  'Standard',
  'Student Status',
  'Attendance Status',
  'Fee Status',
  'Amount Paid',
  'Paid Date',
  'Synced At',
]
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type RecordInput =
  | { recordType: 'student'; studentId: string }
  | { recordType: 'attendance'; studentId: string; attendanceDate: string }
  | { recordType: 'fee'; studentId: string; monthYear: string }

type SheetRow = (string | number)[]

type GoogleServiceAccount = {
  client_email?: string
  private_key?: string
  token_uri?: string
}

type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string | null
          full_name: string | null
          role: 'admin' | 'staff'
          can_edit: boolean
          created_at: string
        }
        Insert: {
          id: string
          email?: string | null
          full_name?: string | null
          role?: 'admin' | 'staff'
          can_edit?: boolean
          created_at?: string
        }
        Update: {
          email?: string | null
          full_name?: string | null
          role?: 'admin' | 'staff'
          can_edit?: boolean
        }
        Relationships: []
      }
      students: {
        Row: {
          id: string
          name: string
          standard: string
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          standard: string
          is_active?: boolean
          created_at?: string
        }
        Update: {
          name?: string
          standard?: string
          is_active?: boolean
        }
        Relationships: []
      }
      attendance: {
        Row: {
          id: string
          student_id: string
          attendance_date: string
          status: 'P' | 'A'
          marked_by: string | null
        }
        Insert: {
          id?: string
          student_id: string
          attendance_date: string
          status: 'P' | 'A'
          marked_by?: string | null
        }
        Update: {
          status?: 'P' | 'A'
          marked_by?: string | null
        }
        Relationships: []
      }
      fees: {
        Row: {
          id: string
          student_id: string
          month_year: string
          status: 'Paid' | 'Not Paid'
          amount_paid: number
          paid_date: string | null
          updated_by: string | null
        }
        Insert: {
          id?: string
          student_id: string
          month_year: string
          status?: 'Paid' | 'Not Paid'
          amount_paid?: number
          paid_date?: string | null
          updated_by?: string | null
        }
        Update: {
          status?: 'Paid' | 'Not Paid'
          amount_paid?: number
          paid_date?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

function respond(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

function readDefaultApiKey(keysVariable: string, legacyVariable: string): string | null {
  const keysJson = Deno.env.get(keysVariable)
  if (!keysJson) return Deno.env.get(legacyVariable) ?? null

  let keys: unknown
  try {
    keys = JSON.parse(keysJson)
  } catch {
    throw new Error(`${keysVariable} is not valid JSON.`)
  }
  if (
    typeof keys !== 'object' ||
    keys === null ||
    !('default' in keys) ||
    typeof keys.default !== 'string'
  ) {
    throw new Error(`${keysVariable} does not contain a default API key.`)
  }
  return keys.default
}

function isValidMonth(monthYear: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(monthYear)
}

function isValidDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00.000Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date
}

function parseRecords(body: unknown): RecordInput[] {
  if (
    typeof body !== 'object' ||
    body === null ||
    !('records' in body) ||
    !Array.isArray(body.records) ||
    body.records.length === 0 ||
    body.records.length > 500
  ) {
    throw new Error('Provide between 1 and 500 records to sync.')
  }

  return body.records.map((record: unknown) => {
    if (typeof record !== 'object' || record === null || !('recordType' in record)) {
      throw new Error('Every sync record must include a record type.')
    }

    const candidate = record as Record<string, unknown>
    const { recordType, studentId } = candidate
    if (typeof studentId !== 'string' || !uuidPattern.test(studentId)) {
      throw new Error('Every sync record must include a valid student ID.')
    }
    if (recordType === 'student') return { recordType, studentId }
    if (recordType === 'attendance') {
      if (typeof candidate.attendanceDate !== 'string' || !isValidDate(candidate.attendanceDate)) {
        throw new Error('Attendance sync requires a valid date.')
      }
      return { recordType, studentId, attendanceDate: candidate.attendanceDate }
    }
    if (recordType === 'fee') {
      if (typeof candidate.monthYear !== 'string' || !isValidMonth(candidate.monthYear)) {
        throw new Error('Fee sync requires a valid YYYY-MM month.')
      }
      return { recordType, studentId, monthYear: candidate.monthYear }
    }
    throw new Error('Unsupported sync record type.')
  })
}

function bytesFromBase64(value: string) {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function base64UrlEncode(value: string | Uint8Array) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

async function getGoogleAccessToken(credentials: GoogleServiceAccount) {
  if (!credentials.client_email || !credentials.private_key) {
    throw new Error('Google service account JSON must include client_email and private_key.')
  }
  const tokenUri = credentials.token_uri || 'https://oauth2.googleapis.com/token'
  const now = Math.floor(Date.now() / 1000)
  const unsignedToken = [
    base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    base64UrlEncode(
      JSON.stringify({
        iss: credentials.client_email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: tokenUri,
        iat: now,
        exp: now + 3600,
      }),
    ),
  ].join('.')
  const privateKey = credentials.private_key
    .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '')
  const signingKey = await crypto.subtle.importKey(
    'pkcs8',
    bytesFromBase64(privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signingKey,
    new TextEncoder().encode(unsignedToken),
  )
  const assertion = `${unsignedToken}.${base64UrlEncode(new Uint8Array(signature))}`
  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  const responseBody = await response.json().catch(() => ({}))
  if (!response.ok || typeof responseBody.access_token !== 'string') {
    throw new Error('Unable to authenticate with the Google service account.')
  }
  return responseBody.access_token as string
}

async function googleRequest<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers ?? {}),
    },
  })
  const responseText = await response.text()
  if (!response.ok) {
    let reason = responseText
    try {
      const body = JSON.parse(responseText)
      reason = body.error?.message ?? reason
    } catch {
      // Keep the original response text when Google returns a non-JSON error.
    }
    throw new Error(`Google Sheets API error (${response.status}): ${reason.slice(0, 300)}`)
  }
  return (responseText ? JSON.parse(responseText) : {}) as T
}

async function getOrCreateTab(spreadsheetId: string, accessToken: string) {
  const url = `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`
  const readTabs = async () => {
    const result = await googleRequest<{
      sheets?: { properties?: { sheetId?: number; title?: string } }[]
    }>(url, accessToken)
    return result.sheets?.find((sheet) => sheet.properties?.title === tabName)?.properties
  }

  const existing = await readTabs()
  if (typeof existing?.sheetId === 'number') return existing.sheetId

  try {
    const result = await googleRequest<{
      replies?: { addSheet?: { properties?: { sheetId?: number } } }[]
    }>(`${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tabName } } }] }),
    })
    const createdId = result.replies?.[0]?.addSheet?.properties?.sheetId
    if (typeof createdId !== 'number') throw new Error('Google did not create the Records tab.')
    return createdId
  } catch (error) {
    const createdByAnotherRequest = await readTabs()
    if (typeof createdByAnotherRequest?.sheetId === 'number') {
      return createdByAnotherRequest.sheetId
    }
    throw error
  }
}

async function loadRecord(
  client: SupabaseClient<Database>,
  input: RecordInput,
): Promise<{ key: string; row: SheetRow | null }> {
  const key = `${input.recordType}|${input.studentId}|${
    input.recordType === 'attendance'
      ? input.attendanceDate
      : input.recordType === 'fee'
        ? input.monthYear
        : ''
  }`

  const { data: student, error: studentError } = await client
    .from('students')
    .select('id, name, standard, is_active, created_at')
    .eq('id', input.studentId)
    .maybeSingle()
  if (studentError) throw new Error(`Unable to read student for Sheets sync: ${studentError.message}`)
  if (!student) return { key, row: null }

  const syncedAt = new Date().toISOString()
  const studentStatus = student.is_active ? 'Active' : 'Archived'
  if (input.recordType === 'student') {
    return {
      key,
      row: [
        key,
        'Student',
        '',
        String(student.created_at).slice(0, 10),
        student.id,
        student.name,
        student.standard,
        studentStatus,
        '',
        '',
        '',
        '',
        syncedAt,
      ],
    }
  }

  if (input.recordType === 'attendance') {
    const { data, error } = await client
      .from('attendance')
      .select('attendance_date, status')
      .eq('student_id', input.studentId)
      .eq('attendance_date', input.attendanceDate)
      .maybeSingle()
    if (error) throw new Error(`Unable to read attendance for Sheets sync: ${error.message}`)
    if (!data) return { key, row: null }
    return {
      key,
      row: [
        key,
        'Attendance',
        input.attendanceDate.slice(0, 7),
        input.attendanceDate,
        student.id,
        student.name,
        student.standard,
        studentStatus,
        data.status,
        '',
        '',
        '',
        syncedAt,
      ],
    }
  }

  const { data, error } = await client
    .from('fees')
    .select('month_year, status, amount_paid, paid_date')
    .eq('student_id', input.studentId)
    .eq('month_year', input.monthYear)
    .maybeSingle()
  if (error) throw new Error(`Unable to read fee for Sheets sync: ${error.message}`)
  if (!data) return { key, row: null }
  return {
    key,
    row: [
      key,
      'Fee',
      data.month_year,
      '',
      student.id,
      student.name,
      student.standard,
      studentStatus,
      '',
      data.status,
      Number(data.amount_paid) || 0,
      data.paid_date ?? '',
      syncedAt,
    ],
  }
}

async function syncIncrementalRecords(
  client: SupabaseClient<Database>,
  spreadsheetId: string,
  accessToken: string,
  inputs: RecordInput[],
) {
  const uniqueInputs = new Map<string, RecordInput>()
  for (const input of inputs) {
    const key = `${input.recordType}|${input.studentId}|${
      input.recordType === 'attendance'
        ? input.attendanceDate
        : input.recordType === 'fee'
          ? input.monthYear
          : ''
    }`
    uniqueInputs.set(key, input)
  }
  const records = await Promise.all(
    [...uniqueInputs.values()].map((input) => loadRecord(client, input)),
  )
  const sheetId = await getOrCreateTab(spreadsheetId, accessToken)
  const range = encodeURIComponent(`${tabName}!A:M`)
  const sheetData = await googleRequest<{ values?: unknown[][] }>(
    `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    accessToken,
  )
  const values = sheetData.values ?? []
  if (!values.length || values[0]?.[0] !== headers[0]) {
    await googleRequest(
      `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabName}!A1:M1`)}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [headers] }),
      },
    )
    if (!values.length) values.push(headers)
  }

  const rowByKey = new Map<string, number>()
  values.forEach((row, index) => {
    if (index > 0 && typeof row[0] === 'string' && !rowByKey.has(row[0])) {
      rowByKey.set(row[0], index + 1)
    }
  })
  const updates: { range: string; values: SheetRow[] }[] = []
  const appends: SheetRow[] = []
  const deletions: number[] = []
  for (const record of records) {
    const rowNumber = rowByKey.get(record.key)
    if (record.row && rowNumber) {
      updates.push({ range: `${tabName}!A${rowNumber}:M${rowNumber}`, values: [record.row] })
    } else if (record.row) {
      appends.push(record.row)
    } else if (rowNumber) {
      deletions.push(rowNumber)
    }
  }

  if (updates.length) {
    await googleRequest(
      `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ valueInputOption: 'RAW', data: updates }),
      },
    )
  }
  if (appends.length) {
    await googleRequest(
      `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabName}!A:M`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: appends }),
      },
    )
  }
  if (deletions.length) {
    const requests = deletions
      .sort((left, right) => right - left)
      .map((rowNumber) => ({
        deleteDimension: {
          range: {
            sheetId,
            dimension: 'ROWS',
            startIndex: rowNumber - 1,
            endIndex: rowNumber,
          },
        },
      }))
    await googleRequest(
      `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      },
    )
  }
  return records.length
}

async function syncFullSnapshot(
  client: SupabaseClient<Database>,
  spreadsheetId: string,
  accessToken: string,
) {
  const [students, attendanceRecords, feeRecords] = await Promise.all([
    fetchAllPages(
      (from, to) =>
        client
          .from('students')
          .select('id, name, standard, is_active, created_at')
          .order('id')
          .range(from, to),
      'students',
    ),
    fetchAllPages(
      (from, to) =>
        client
          .from('attendance')
          .select('student_id, attendance_date, status')
          .order('student_id')
          .order('attendance_date')
          .range(from, to),
      'attendance',
    ),
    fetchAllPages(
      (from, to) =>
        client
          .from('fees')
          .select('student_id, month_year, status, amount_paid, paid_date')
          .order('student_id')
          .order('month_year')
          .range(from, to),
      'fees',
    ),
  ])

  const syncedAt = new Date().toISOString()
  const studentById = new Map(
    students.map((student) => [student.id, student] as const),
  )
  const rows: SheetRow[] = students.map((student) => [
    `student|${student.id}|`,
    'Student',
    '',
    String(student.created_at).slice(0, 10),
    student.id,
    student.name,
    student.standard,
    student.is_active ? 'Active' : 'Archived',
    '',
    '',
    '',
    '',
    syncedAt,
  ])
  for (const attendance of attendanceRecords) {
    const student = studentById.get(attendance.student_id)
    if (!student) continue
    rows.push([
      `attendance|${student.id}|${attendance.attendance_date}`,
      'Attendance',
      attendance.attendance_date.slice(0, 7),
      attendance.attendance_date,
      student.id,
      student.name,
      student.standard,
      student.is_active ? 'Active' : 'Archived',
      attendance.status,
      '',
      '',
      '',
      syncedAt,
    ])
  }
  for (const fee of feeRecords) {
    const student = studentById.get(fee.student_id)
    if (!student) continue
    rows.push([
      `fee|${student.id}|${fee.month_year}`,
      'Fee',
      fee.month_year,
      '',
      student.id,
      student.name,
      student.standard,
      student.is_active ? 'Active' : 'Archived',
      '',
      fee.status,
      Number(fee.amount_paid) || 0,
      fee.paid_date ?? '',
      syncedAt,
    ])
  }

  const sheetId = await getOrCreateTab(spreadsheetId, accessToken)
  await googleRequest(
    `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(tabName)}:clear`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    },
  )
  await googleRequest(
    `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabName}!A1:M1`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [headers] }),
    },
  )
  for (let index = 0; index < rows.length; index += 500) {
    await googleRequest(
      `${spreadsheetApi}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabName}!A:M`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: rows.slice(index, index + 500) }),
      },
    )
  }

  return { recordsSynced: rows.length, sheetId }
}

async function fetchAllPages<T>(
  readPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  tableName: string,
) {
  const pageSize = 1000
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await readPage(from, from + pageSize - 1)
    if (error) throw new Error(`Unable to read ${tableName}: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return rows
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond(405, { error: 'Only POST requests are supported.' })

  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return respond(401, { error: 'A valid signed-in session is required.' })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return respond(400, { error: 'Request body must be valid JSON.' })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  let publishableKey: string | null
  try {
    publishableKey = readDefaultApiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
  } catch (error) {
    return respond(500, {
      error: error instanceof Error ? error.message : 'Unable to read the Supabase API key.',
    })
  }
  if (!supabaseUrl || !publishableKey) {
    return respond(500, { error: 'Supabase URL or publishable key is missing.' })
  }

  const client = createClient<Database>(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser(token)
  if (authError || !user) {
    return respond(401, { error: 'Your session is invalid or has expired. Sign in again.' })
  }

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('role, can_edit')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError) {
    return respond(500, { error: `Unable to verify edit access: ${profileError.message}` })
  }
  if (!profile || (profile.role !== 'admin' && profile.can_edit !== true)) {
    return respond(403, { error: 'Edit access is required to sync records to Google Sheets.' })
  }

  const fullSync = typeof body === 'object' && body !== null && 'fullSync' in body && body.fullSync === true
  if (
    fullSync &&
    profile.role !== 'admin'
  ) {
    return respond(403, { error: 'Only an admin can run a full historical sync.' })
  }

  const serviceAccountJson = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON')
  const spreadsheetId = Deno.env.get('GOOGLE_SHEETS_SPREADSHEET_ID')
  if (!serviceAccountJson || !spreadsheetId) {
    return respond(503, {
      error: 'Google Sheets is not configured. Add the service account JSON and spreadsheet ID to Supabase Edge Function secrets.',
    })
  }

  let credentials: GoogleServiceAccount
  try {
    credentials = JSON.parse(serviceAccountJson) as GoogleServiceAccount
  } catch {
    return respond(500, { error: 'GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.' })
  }
  if (!credentials.client_email || !credentials.private_key) {
    return respond(500, { error: 'Google service account JSON must include client_email and private_key.' })
  }

  try {
    const accessToken = await getGoogleAccessToken(credentials)
    if (fullSync) {
      const result = await syncFullSnapshot(client, spreadsheetId, accessToken)
      return respond(200, { synced: true, ...result })
    }

    let inputs: RecordInput[]
    try {
      inputs = parseRecords(body)
    } catch (error) {
      return respond(400, {
        error: error instanceof Error ? error.message : 'Invalid sync records.',
      })
    }
    const recordsSynced = await syncIncrementalRecords(
      client,
      spreadsheetId,
      accessToken,
      inputs,
    )
    return respond(200, { synced: true, recordsSynced })
  } catch (error) {
    return respond(502, {
      error: error instanceof Error ? error.message : 'Unable to sync records to Google Sheets.',
    })
  }
})
