import { useEffect, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import {
  clearAuthToken,
  clearProfile,
  getProfile,
  type StoredProfile,
} from '../api/auth'
import { roleLabels } from '../dashboard/dashboardUtils'
import { EmployeeSurveyShell } from './EmployeeSurveyShell'
import {
  loadSubmissions,
  loadSurveys,
  type SurveyListItem,
} from './surveyStorage'
import { categoryLabel, formatSurveyDate } from './surveyUtils'

export default function MySurveysPage() {
  const [profile] = useState<StoredProfile | null>(getProfile)
  const companyId = profile?.companyId ?? null
  const userId = profile?.userId ?? profile?.email ?? 'anonymous'
  const [surveys, setSurveys] = useState<SurveyListItem[]>(() =>
    loadSurveys(companyId).filter((item) => item.is_active),
  )
  const [submissions, setSubmissions] = useState(() =>
    loadSubmissions(companyId, userId),
  )

  useEffect(() => {
    document.title = 'Мои опросы — HR Analytics'
  }, [])

  useEffect(() => {
    const refresh = () => {
      setSurveys(loadSurveys(companyId).filter((item) => item.is_active))
      setSubmissions(loadSubmissions(companyId, userId))
    }

    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)

    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [companyId, userId])

  const handleLogout = () => {
    clearAuthToken()
    clearProfile()
  }

  const pendingCount = surveys.filter((item) => !submissions[item.id]).length

  return (
    <EmployeeSurveyShell
      userName={profile?.fullName || profile?.email || 'Пользователь'}
      companyName={profile?.companyName ?? ''}
      roleLabel={profile ? roleLabels[profile.role] ?? profile.role : 'Сотрудник'}
      title="Мои опросы"
      description="Активные опросники вашей компании."
      active="list"
      onLogout={handleLogout}
    >
      <div className="survey-toolbar">
        <div>
          <h2>Опросники компании</h2>
          <p>
            {!companyId
              ? 'Не удалось определить компанию'
              : pendingCount > 0
                ? `${pendingCount} ${
                    pendingCount === 1
                      ? 'опрос ждёт'
                      : pendingCount < 5
                        ? 'опроса ждут'
                        : 'опросов ждут'
                  } ответа`
                : surveys.length > 0
                  ? 'Все активные опросники пройдены'
                  : 'Сейчас нет опросов к прохождению'}
          </p>
        </div>
      </div>

      {surveys.length === 0 ? (
        <div className="survey-empty">
          <div className="survey-empty-icon" aria-hidden="true">
            <ClipboardList size={24} />
          </div>
          <strong>Пока нет опросников</strong>
          <p>
            Когда владелец или HR создаст опросник в этой компании, он появится
            здесь.
          </p>
        </div>
      ) : (
        <div className="survey-grid">
          {surveys.map((item) => {
            const submitted = Boolean(submissions[item.id])

            return (
              <article className="survey-card" key={item.id}>
                <div className="survey-card-top">
                  <div>
                    <h3 className="survey-card-title">{item.title}</h3>
                    {item.description ? (
                      <p className="survey-card-copy">{item.description}</p>
                    ) : null}
                  </div>
                  <span
                    className={`survey-status ${submitted ? 'is-off' : 'is-on'}`}
                  >
                    {submitted ? 'Сдано' : 'К прохождению'}
                  </span>
                </div>
                <div className="survey-card-meta">
                  <span className="survey-chip">
                    {categoryLabel(item.category)}
                  </span>
                  <span className="survey-chip">
                    {item.questionCount}{' '}
                    {item.questionCount === 1
                      ? 'вопрос'
                      : item.questionCount < 5
                        ? 'вопроса'
                        : 'вопросов'}
                  </span>
                  <span className="survey-chip">
                    {formatSurveyDate(item.created_at)}
                  </span>
                </div>
                <div className="survey-card-actions">
                  {submitted ? (
                    <button
                      className="dashboard-btn dashboard-btn--ghost"
                      type="button"
                      disabled
                    >
                      Ответы отправлены
                    </button>
                  ) : (
                    <a className="dashboard-btn" href={`/my-surveys/${item.id}`}>
                      Пройти
                    </a>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </EmployeeSurveyShell>
  )
}
