import type { ReactNode } from 'react'
import { ClipboardList } from 'lucide-react'
import { DashboardHeader } from '../dashboard/DashboardHeader'
import '../dashboard/CompanyDashboard.css'
import './Surveys.css'

interface EmployeeSurveyShellProps {
  userName: string
  companyName: string
  roleLabel: string
  title: string
  description?: string
  active: 'list' | 'take'
  onLogout: () => void
  children: ReactNode
}

export function EmployeeSurveyShell({
  userName,
  companyName,
  roleLabel,
  title,
  description,
  active,
  onLogout,
  children,
}: EmployeeSurveyShellProps) {
  return (
    <main className="dashboard">
      <DashboardHeader
        userName={userName}
        companyName={companyName}
        roleLabel={roleLabel}
        onLogout={onLogout}
      />

      <div className="dashboard-layout">
        <div className="dashboard-intro">
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>

        <nav className="dashboard-nav" aria-label="Разделы сотрудника">
          <a
            href="/my-surveys"
            className={active === 'list' || active === 'take' ? 'is-active' : ''}
          >
            <ClipboardList size={17} />
            Мои опросы
          </a>
        </nav>

        <section className="dashboard-panel">{children}</section>
      </div>
    </main>
  )
}
