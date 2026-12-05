import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import {
  clearAuthToken,
  clearProfile,
  getProfile,
  type StoredProfile,
} from '../api/auth'
import type { SurveyQuestionDto } from '../api/surveys'
import { roleLabels } from '../dashboard/dashboardUtils'
import { EmployeeSurveyShell } from './EmployeeSurveyShell'
import {
  loadSubmissions,
  loadSurveyDetail,
  markSurveySubmitted,
} from './surveyStorage'

interface TakeSurveyPageProps {
  surveyId: string
}

type AnswerValue = string | number | number[]

function emptyAnswer(question: SurveyQuestionDto): AnswerValue {
  if (question.question_type === 'slider') return 3
  if (question.question_type === 'radio') return -1
  if (question.question_type === 'checkbox') return []
  return ''
}

function ScaleSlider({
  value,
  onChange,
}: {
  value: number
  onChange: (value: number) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)

  const setFromClientX = (clientX: number) => {
    const track = trackRef.current

    if (!track) {
      return
    }

    const rect = track.getBoundingClientRect()
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    onChange(1 + pct * 4)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    setFromClientX(event.clientX)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      return
    }

    setFromClientX(event.clientX)
  }

  const pct = `${((value - 1) / 4) * 100}%`

  return (
    <div className="survey-scale">
      <div
        ref={trackRef}
        className="survey-scale-track"
        role="slider"
        tabIndex={0}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={Math.round(value)}
        aria-label="Оценка от 1 до 5"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            onChange(Math.min(5, value + 0.25))
          }

          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            onChange(Math.max(1, value - 0.25))
          }
        }}
      >
        <div className="survey-scale-rail" />
        <div className="survey-scale-fill" style={{ width: pct }} />
        <div className="survey-scale-thumb" style={{ left: pct }} />
      </div>
      <div className="survey-scale-labels">
        <span>1 · слабо</span>
        <strong>{Math.round(value)}</strong>
        <span>5 · сильно</span>
      </div>
    </div>
  )
}

function questionOptions(question: SurveyQuestionDto) {
  return Array.isArray(question.options_json) ? question.options_json : []
}

export default function TakeSurveyPage({ surveyId }: TakeSurveyPageProps) {
  const [profile] = useState<StoredProfile | null>(getProfile)
  const companyId = profile?.companyId ?? null
  const userId = profile?.userId ?? profile?.email ?? 'anonymous'
  const survey = useMemo(
    () => loadSurveyDetail(companyId, surveyId),
    [companyId, surveyId],
  )
  const questions = useMemo(() => {
    if (!survey) {
      return []
    }

    return [...survey.questions].sort(
      (left, right) => (left.order_index ?? 0) - (right.order_index ?? 0),
    )
  }, [survey])
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(() => {
    const initial: Record<string, AnswerValue> = {}
    const found = loadSurveyDetail(companyId, surveyId)
    found?.questions.forEach((question) => {
      initial[question.id] = emptyAnswer(question)
    })
    return initial
  })
  const alreadySent = Boolean(loadSubmissions(companyId, userId)[surveyId])
  const [sent, setSent] = useState(alreadySent)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = survey
      ? `${survey.title} — HR Analytics`
      : 'Опрос — HR Analytics'
  }, [survey])

  const handleLogout = () => {
    clearAuthToken()
    clearProfile()
  }

  const toggleCheck = (questionId: string, optionIndex: number) => {
    setAnswers((current) => {
      const value = current[questionId]
      const list = Array.isArray(value) ? value : []
      return {
        ...current,
        [questionId]: list.includes(optionIndex)
          ? list.filter((item) => item !== optionIndex)
          : [...list, optionIndex],
      }
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const missing = questions.find((question) => {
      if (!question.is_required) return false
      const value = answers[question.id]

      if (question.question_type === 'text') {
        return typeof value !== 'string' || !value.trim()
      }

      if (question.question_type === 'radio') {
        return typeof value !== 'number' || value < 0
      }

      if (question.question_type === 'checkbox') {
        return !Array.isArray(value) || value.length === 0
      }

      return false
    })

    if (missing) {
      setError('Заполните обязательные вопросы')
      return
    }

    markSurveySubmitted(companyId, userId, surveyId)
    setError('')
    setSent(true)
  }

  const filledCount = questions.filter((question) => {
    const value = answers[question.id]

    if (question.question_type === 'text') {
      return typeof value === 'string' && value.trim().length > 0
    }

    if (question.question_type === 'radio') {
      return typeof value === 'number' && value >= 0
    }

    if (question.question_type === 'checkbox') {
      return Array.isArray(value) && value.length > 0
    }

    return typeof value === 'number'
  }).length

  const progress = questions.length
    ? Math.round((filledCount / questions.length) * 100)
    : 0

  return (
    <EmployeeSurveyShell
      userName={profile?.fullName || profile?.email || 'Пользователь'}
      companyName={profile?.companyName ?? ''}
      roleLabel={profile ? roleLabels[profile.role] ?? profile.role : 'Сотрудник'}
      title={survey?.title || 'Опрос'}
      description={
        survey
          ? survey.description || 'Ответы сохраняются в контексте вашей компании.'
          : 'Опросник не найден в этой компании.'
      }
      active="take"
      onLogout={handleLogout}
    >
      <div className="survey-toolbar">
        <div>
          <h2>Прохождение опроса</h2>
          <p>
            {survey
              ? 'Заполните вопросы и отправьте ответы.'
              : 'Проверьте ссылку или вернитесь к списку опросников.'}
          </p>
        </div>
        <a className="dashboard-btn dashboard-btn--ghost" href="/my-surveys">
          <ArrowLeft size={15} />
          К моим опросам
        </a>
      </div>

      {!survey ? (
        <p className="survey-error">
          Опросник не найден. Его должен создать владелец или HR этой компании.
        </p>
      ) : questions.length === 0 ? (
        <p className="survey-error">
          В опроснике пока нет вопросов. Откройте его в конструкторе, чтобы
          подтянуть состав.
        </p>
      ) : sent ? (
        <div className="survey-empty">
          <strong>Ответы отправлены</strong>
          <p>Спасибо. Оценка «{survey.title}» сохранена для вашей компании.</p>
          <a className="dashboard-btn" href="/my-surveys">
            К моим опросам
          </a>
        </div>
      ) : (
        <form className="survey-editor" onSubmit={handleSubmit}>
          {error && <p className="survey-error">{error}</p>}

          <div className="survey-take-progress">
            <div className="survey-take-bar" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
            <p>
              {filledCount} из {questions.length} вопросов
            </p>
          </div>

          <div className="survey-question-list">
            {questions.map((question) => {
              const value = answers[question.id]
              const slider = typeof value === 'number' && value >= 1 ? value : 3
              const options = questionOptions(question)

              return (
                <div className="survey-question" key={question.id}>
                  <h3 className="survey-take-prompt">{question.question_text}</h3>

                  {question.question_type === 'text' && (
                    <div className="dashboard-field">
                      <textarea
                        id={question.id}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(event) =>
                          setAnswers((current) => ({
                            ...current,
                            [question.id]: event.target.value,
                          }))
                        }
                        placeholder="Коротко, конкретный пример"
                      />
                    </div>
                  )}

                  {question.question_type === 'slider' && (
                    <ScaleSlider
                      value={slider}
                      onChange={(next) =>
                        setAnswers((current) => ({
                          ...current,
                          [question.id]: next,
                        }))
                      }
                    />
                  )}

                  {question.question_type === 'radio' && (
                    <div className="survey-choice-list">
                      {options.map((option, index) => {
                        const on = value === index
                        return (
                          <button
                            className={`survey-check${on ? ' is-on' : ''}`}
                            type="button"
                            key={`${question.id}-radio-${index}`}
                            onClick={() =>
                              setAnswers((current) => ({
                                ...current,
                                [question.id]: index,
                              }))
                            }
                          >
                            <span className="survey-mark survey-mark--radio">
                              {on ? <span className="survey-mark-dot" /> : null}
                            </span>
                            {option}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {question.question_type === 'checkbox' && (
                    <div className="survey-choice-list">
                      {options.map((option, index) => {
                        const list = Array.isArray(value) ? value : []
                        const on = list.includes(index)
                        return (
                          <button
                            className={`survey-check${on ? ' is-on' : ''}`}
                            type="button"
                            key={`${question.id}-check-${index}`}
                            onClick={() => toggleCheck(question.id, index)}
                          >
                            <span className="survey-mark survey-mark--check">
                              {on ? <Check size={11} strokeWidth={3} /> : null}
                            </span>
                            {option}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="survey-editor-actions">
            <button className="dashboard-btn" type="submit">
              Отправить ответы
            </button>
          </div>
        </form>
      )}
    </EmployeeSurveyShell>
  )
}
