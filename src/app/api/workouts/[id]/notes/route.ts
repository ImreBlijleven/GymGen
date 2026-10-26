import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const MAX_NOTE_LENGTH = 2000

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { exercise_index, notes } = await request.json()
  if (typeof exercise_index !== 'number' || typeof notes !== 'string') {
    return NextResponse.json({ error: 'exercise_index and notes required' }, { status: 400 })
  }
  if (notes.length > MAX_NOTE_LENGTH) {
    return NextResponse.json({ error: `Notes must be under ${MAX_NOTE_LENGTH} characters` }, { status: 400 })
  }

  const { data: workout } = await supabase
    .from('workouts')
    .select('plan')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!workout) return NextResponse.json({ error: 'Workout not found' }, { status: 404 })
  if (!workout.plan.exercises[exercise_index]) {
    return NextResponse.json({ error: 'Exercise not found' }, { status: 404 })
  }

  // Patch only this exercise's notes so concurrent edits elsewhere in the plan aren't clobbered
  const updatedExercises = [...workout.plan.exercises]
  const trimmed = notes.trim()
  const exercise = { ...updatedExercises[exercise_index] }
  if (trimmed) exercise.user_notes = trimmed
  else delete exercise.user_notes
  updatedExercises[exercise_index] = exercise
  const updatedPlan = { ...workout.plan, exercises: updatedExercises }

  const { error } = await supabase
    .from('workouts')
    .update({ plan: updatedPlan })
    .eq('id', id)
    .eq('user_id', user.id)

  if (error) return NextResponse.json({ error: 'Failed to save notes' }, { status: 500 })
  return NextResponse.json({ ok: true, user_notes: trimmed || null })
}
