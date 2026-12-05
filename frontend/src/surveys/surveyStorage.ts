import type { SurveyDto } from '../api/surveys'

export interface SurveyListItem {
  id: string
  title: string
  description: string | null
  category: string | null
  is_active: boolean
  created_at: string
  questionCount: number
}

const SURVEYS_KEY = 'hr_dashboard_surveys'
const DETAILS_KEY = 'hr_dashboard_survey_details'
const SUBMISSIONS_KEY = 'hr_survey_submissions'

function keyFor(companyId: string | null) {
  return companyId ? `${SURVEYS_KEY}:${companyId}` : SURVEYS_KEY
}

function detailsKeyFor(companyId: string | null) {
  return companyId ? `${DETAILS_KEY}:${companyId}` : DETAILS_KEY
}

function submissionsKeyFor(companyId: string | null, userId: string) {
  return companyId
    ? `${SUBMISSIONS_KEY}:${companyId}:${userId}`
    : `${SUBMISSIONS_KEY}:${userId}`
}

function readRecord(value: unknown) {
  if (!value || typeof value !== 'object') {
    return null
  }

  return value as Record<string, unknown>
}

function readText(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function toListItem(value: unknown): SurveyListItem | null {
  const record = readRecord(value)

  if (!record || typeof record.id !== 'string' || !record.id) {
    return null
  }

  return {
    id: record.id,
    title: readText(record.title) || 'Без названия',
    description:
      typeof record.description === 'string' ? record.description : null,
    category: typeof record.category === 'string' ? record.category : null,
    is_active: record.is_active !== false,
    created_at: readText(record.created_at),
    questionCount:
      typeof record.questionCount === 'number' ? record.questionCount : 0,
  }
}

function toSurveyDto(value: unknown): SurveyDto | null {
  const record = readRecord(value)

  if (!record || typeof record.id !== 'string' || !record.id) {
    return null
  }

  const questions = Array.isArray(record.questions) ? record.questions : []

  return {
    id: record.id,
    company_id: readText(record.company_id),
    title: readText(record.title) || 'Без названия',
    description:
      typeof record.description === 'string' ? record.description : null,
    category: typeof record.category === 'string' ? record.category : null,
    is_active: record.is_active !== false,
    created_by: readText(record.created_by),
    created_at: readText(record.created_at),
    updated_at: readText(record.updated_at),
    questions: questions.filter((item) => {
      const question = readRecord(item)
      return Boolean(question && typeof question.id === 'string')
    }) as SurveyDto['questions'],
  }
}

function loadDetailsMap(companyId: string | null) {
  const raw = localStorage.getItem(detailsKeyFor(companyId))

  if (!raw) {
    return {} as Record<string, SurveyDto>
  }

  try {
    const parsed: unknown = JSON.parse(raw)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {} as Record<string, SurveyDto>
    }

    const next: Record<string, SurveyDto> = {}

    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const survey = toSurveyDto(value)

      if (survey) {
        next[id] = survey
      }
    }

    return next
  } catch {
    return {} as Record<string, SurveyDto>
  }
}

function saveDetailsMap(
  companyId: string | null,
  details: Record<string, SurveyDto>,
) {
  localStorage.setItem(detailsKeyFor(companyId), JSON.stringify(details))
}

export function toSurveyListItem(survey: SurveyDto): SurveyListItem {
  return {
    id: survey.id,
    title: survey.title,
    description: survey.description,
    category: survey.category,
    is_active: survey.is_active,
    created_at: survey.created_at,
    questionCount: survey.questions?.length ?? 0,
  }
}

export function loadSurveys(companyId: string | null): SurveyListItem[] {
  const raw = localStorage.getItem(keyFor(companyId))

  if (!raw) {
    return []
  }

  try {
    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed
      .map(toListItem)
      .filter((item): item is SurveyListItem => item !== null)
  } catch {
    return []
  }
}

export function saveSurveys(
  companyId: string | null,
  surveys: SurveyListItem[],
) {
  localStorage.setItem(keyFor(companyId), JSON.stringify(surveys))
}

export function upsertSurvey(
  companyId: string | null,
  survey: SurveyListItem,
) {
  const current = loadSurveys(companyId)
  const next = current.some((item) => item.id === survey.id)
    ? current.map((item) => (item.id === survey.id ? survey : item))
    : [survey, ...current]

  saveSurveys(companyId, next)
  return next
}

export function persistCompanySurvey(
  companyId: string | null,
  survey: SurveyDto,
) {
  const existing = loadSurveyDetail(companyId, survey.id)
  const questions =
    Array.isArray(survey.questions) && survey.questions.length > 0
      ? survey.questions
      : existing?.questions ?? []
  const stored: SurveyDto = { ...survey, questions }

  upsertSurvey(companyId, toSurveyListItem(stored))
  const details = loadDetailsMap(companyId)
  details[stored.id] = stored
  saveDetailsMap(companyId, details)
  return stored
}

export function loadSurveyDetail(
  companyId: string | null,
  surveyId: string,
) {
  return loadDetailsMap(companyId)[surveyId] ?? null
}

export function removeSurvey(companyId: string | null, surveyId: string) {
  const next = loadSurveys(companyId).filter((item) => item.id !== surveyId)
  saveSurveys(companyId, next)
  const details = loadDetailsMap(companyId)
  delete details[surveyId]
  saveDetailsMap(companyId, details)
  return next
}

export function loadSubmissions(
  companyId: string | null,
  userId: string,
): Record<string, string> {
  const raw = localStorage.getItem(submissionsKeyFor(companyId, userId))

  if (!raw) {
    return {}
  }

  try {
    const parsed: unknown = JSON.parse(raw)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const next: Record<string, string> = {}

    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') {
        next[id] = value
      }
    }

    return next
  } catch {
    return {}
  }
}

export function markSurveySubmitted(
  companyId: string | null,
  userId: string,
  surveyId: string,
) {
  const current = loadSubmissions(companyId, userId)
  current[surveyId] = new Date().toISOString()
  localStorage.setItem(
    submissionsKeyFor(companyId, userId),
    JSON.stringify(current),
  )
}
