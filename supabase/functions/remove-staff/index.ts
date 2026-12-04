import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

function respond(status: number, body: Record<string, string>) {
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

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return respond(405, { error: 'Only POST requests are supported.' })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  let publishableKey: string | null
  let secretKey: string | null
  try {
    publishableKey = readDefaultApiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
    secretKey = readDefaultApiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  } catch (error) {
    return respond(500, {
      error: error instanceof Error ? error.message : 'Unable to read Supabase API keys.',
    })
  }
  if (!supabaseUrl || !publishableKey || !secretKey) {
    return respond(500, {
      error: 'Supabase URL, publishable key, or server-side secret key is missing.',
    })
  }

  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) {
    return respond(401, { error: 'A valid signed-in session is required.' })
  }

  let requestBody: unknown
  try {
    requestBody = await request.json()
  } catch {
    return respond(400, { error: 'Request body must be valid JSON.' })
  }

  const targetUserId =
    typeof requestBody === 'object' && requestBody !== null && 'targetUserId' in requestBody
      ? requestBody.targetUserId
      : null
  if (
    typeof targetUserId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      targetUserId,
    )
  ) {
    return respond(400, { error: 'A valid staff user ID is required.' })
  }

  const authClient = createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const {
    data: { user: caller },
    error: authError,
  } = await authClient.auth.getUser(token)
  if (authError || !caller) {
    return respond(401, { error: 'Your session is invalid or has expired. Sign in again.' })
  }
  if (caller.id === targetUserId) {
    return respond(403, { error: 'You cannot remove your own account.' })
  }

  const { data: callerProfile, error: callerProfileError } = await authClient
    .from('profiles')
    .select('role')
    .eq('id', caller.id)
    .maybeSingle()
  if (callerProfileError) {
    return respond(500, { error: `Unable to verify admin access: ${callerProfileError.message}` })
  }
  if (callerProfile?.role !== 'admin') {
    return respond(403, { error: 'Only an admin can remove staff accounts.' })
  }

  const { data: targetProfile, error: targetProfileError } = await authClient
    .from('profiles')
    .select('id, role')
    .eq('id', targetUserId)
    .maybeSingle()
  if (targetProfileError) {
    return respond(500, { error: `Unable to find the staff profile: ${targetProfileError.message}` })
  }
  if (!targetProfile) {
    return respond(404, { error: 'This staff profile no longer exists.' })
  }
  if (targetProfile.role !== 'staff') {
    return respond(403, { error: 'Only staff accounts can be removed.' })
  }

  const { error: banError } = await adminClient.auth.admin.updateUserById(targetUserId, {
    ban_duration: '876000h',
  })
  if (banError) {
    return respond(500, { error: `Unable to disable staff sign-in: ${banError.message}` })
  }

  const { error: deleteProfileError } = await adminClient
    .from('profiles')
    .delete()
    .eq('id', targetUserId)
  if (deleteProfileError) {
    return respond(500, {
      error: `Staff sign-in was disabled, but their profile could not be removed: ${deleteProfileError.message}`,
    })
  }

  return respond(200, { message: 'Staff sign-in disabled; profile removed and records preserved.' })
})
