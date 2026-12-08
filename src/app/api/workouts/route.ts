import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const page = parseInt(searchParams.get('page') ?? '1')
  const limit = 20
  const offset = (page - 1) * limit

  const { data, error } = await supabase
    .from('workouts')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  return NextResponse.json({ workouts: data })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { plan, source } = body

  // Idempotency: the client's key becomes the row id, so a retried request returns the
  // workout it already created instead of inserting a duplicate.
  const key = request.headers.get('Idempotency-Key')
  const id = key && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key) ? key : undefined
  if (id) {
    const { data: existing } = await supabase.from('workouts').select('*').eq('id', id).eq('user_id', user.id).maybeSingle()
    if (existing) return NextResponse.json({ workout: existing }, { status: 200 })
  }

  const { data, error } = await supabase
    .from('workouts')
    .insert({
      ...(id ? { id } : {}),
      user_id: user.id,
      title: plan.title,
      source,
      plan,
      muscle_groups: plan.muscle_groups,
      duration_minutes: plan.duration_minutes,
      location: plan.location,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  return NextResponse.json({ workout: data }, { status: 201 })
}
