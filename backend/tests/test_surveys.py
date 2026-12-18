import pytest
from httpx import AsyncClient
import jwt
from app.core.config import settings
from sqlalchemy.orm import selectinload

# Тестовые данные
COMPANY_DATA = {
    "name": "Тестовая компания",
    "inn": "1234567890",
    "description": "Тестовое описание",
    "logo_url": None
}

OWNER_DATA = {
    "full_name": "Иванов Иван Иванович",
    "email": "owner@test.com",
    "password": "MyStr0ng!Pass"
}

EMPLOYEE_1_DATA = {
    "full_name": "Петров Петр Петрович",
    "email": "employee1@test.com",
    "password": "An0ther!Pass"
}

EMPLOYEE_2_DATA = {
    "full_name": "Сидоров Сидор Сидорович",
    "email": "employee2@test.com",
    "password": "Th1rd!Pass"
}

SURVEY_DATA = {
    "title": "Оценка компетенций Q4 2026",
    "description": "Ежеквартальная оценка сотрудников",
    "category": "hard_skills",
    "questions": [
        {
            "question_text": "Оцените уровень владения Python",
            "question_type": "slider",
            "order_index": 0,
            "is_required": True
        },
        {
            "question_text": "Какие инструменты используете?",
            "question_type": "radio",
            "order_index": 1,
            "is_required": True,
            "options_json": ["VS Code", "PyCharm", "Jupyter"]
        },
        {
            "question_text": "Комментарий",
            "question_type": "text",
            "order_index": 2,
            "is_required": False
        }
    ]
}


class TestSurveys:
    """Базовые фикстуры для тестов опросов"""

    @pytest.fixture
    async def authenticated_owner(self, client: AsyncClient):
        """Регистрируем компанию и получаем токен владельца"""
        payload = {
            "company": COMPANY_DATA,
            "owner": OWNER_DATA
        }
        response = await client.post("/api/v1/register/company", json=payload)
        assert response.status_code == 201
        company_data = response.json()["company"]

        login_payload = {
            "email": OWNER_DATA["email"],
            "password": OWNER_DATA["password"]
        }
        login_response = await client.post("/api/v1/auth/login", json=login_payload)
        assert login_response.status_code == 200
        token = login_response.json()["access_token"]

        return {
            "company_id": company_data["id"],
            "token": token,
            "headers": {"Authorization": f"Bearer {token}"}
        }

    @pytest.fixture
    async def created_survey(self, client: AsyncClient, authenticated_owner):
        """Создаем опрос и возвращаем его данные"""
        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys",
            json=SURVEY_DATA,
            headers=authenticated_owner["headers"]
        )
        assert response.status_code == 201
        return response.json()

    @pytest.fixture
    async def created_session(self, client: AsyncClient, authenticated_owner, created_survey):
        """Создаем сессию опроса"""
        session_data = {
            "survey_id": created_survey["id"],
            "title": "Оценка за Q4 2026",
            "status": "active"
        }
        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/{created_survey['id']}/sessions",
            json=session_data,
            headers=authenticated_owner["headers"]
        )
        assert response.status_code == 201
        return response.json()


class TestCreateSurvey(TestSurveys):
    """Тесты создания опроса"""

    @pytest.mark.asyncio
    async def test_create_survey_success(self, client: AsyncClient, authenticated_owner):
        """Успешное создание опроса"""
        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys",
            json=SURVEY_DATA,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 201
        data = response.json()

        assert data["title"] == SURVEY_DATA["title"]
        assert data["description"] == SURVEY_DATA["description"]
        assert data["category"] == SURVEY_DATA["category"]
        assert len(data["questions"]) == len(SURVEY_DATA["questions"])
        assert "id" in data
        assert "company_id" in data

    @pytest.mark.asyncio
    async def test_create_survey_without_auth(self, client: AsyncClient, authenticated_owner):
        """Создание опроса без авторизации"""
        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys",
            json=SURVEY_DATA
        )

        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_create_survey_empty_title(self, client: AsyncClient, authenticated_owner):
        """Создание опроса с пустым названием"""
        data = SURVEY_DATA.copy()
        data["title"] = "   "

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys",
            json=data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_create_survey_no_questions(self, client: AsyncClient, authenticated_owner):
        """Создание опроса без вопросов"""
        data = {
            "title": "Тестовый опрос",
            "description": "Тест",
            "category": "hard_skills",
            "questions": []
        }

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys",
            json=data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_create_survey_invalid_category(self, client: AsyncClient, authenticated_owner):
        """Создание опроса с невалидной категорией"""
        data = SURVEY_DATA.copy()
        data["category"] = "invalid_category"

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys",
            json=data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 422


class TestSurveySession(TestSurveys):
    """Тесты управления сессиями"""

    @pytest.mark.asyncio
    async def test_create_session_success(self, client: AsyncClient, authenticated_owner, created_survey):
        """Успешное создание сессии"""
        session_data = {
            "survey_id": created_survey["id"],
            "title": "Оценка за Q4 2026",
            "status": "active"
        }

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/{created_survey['id']}/sessions",
            json=session_data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 201
        data = response.json()

        assert data["title"] == session_data["title"]
        assert data["status"] == "active"
        assert data["survey_id"] == created_survey["id"]

    @pytest.mark.asyncio
    async def test_create_session_invalid_survey(self, client: AsyncClient, authenticated_owner):
        """Создание сессии для несуществующего опроса"""
        session_data = {
            "survey_id": "00000000-0000-0000-0000-000000000000",
            "title": "Тест",
            "status": "draft"
        }

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/00000000-0000-0000-0000-000000000000/sessions",
            json=session_data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 400


class TestSurveyAssignment(TestSurveys):
    """Тесты назначений"""

    @pytest.mark.asyncio
    async def test_create_assignment(self, client: AsyncClient, authenticated_owner, created_session, setup_database):
        """Создание назначения для оценки"""
        test_session_local = setup_database

        from app.models.user import User
        from app.models.company import Employee, EmployeeDepartment
        from app.core.security import get_password_hash
        from sqlalchemy import select
        from sqlalchemy.orm import selectinload
        from datetime import date

        async with test_session_local() as session:
            emp1 = (await session.execute(
                select(Employee)
                .options(selectinload(Employee.departments))
                .limit(1)
            )).scalar_one()

            user2 = User(
                email="employee_assign@test.com",
                hashed_password=get_password_hash("TestPass123!"),
                full_name="Сотрудник Тест",
                role="employee",
                is_active=True
            )
            session.add(user2)
            await session.flush()

            emp2 = Employee(
                company_id=emp1.company_id,
                user_id=user2.id,
                role="employee",
                hire_date=date.today(),
                is_active=True
            )
            session.add(emp2)
            await session.flush()

            first_dept_id = emp1.departments[0].id if emp1.departments else None
            link = EmployeeDepartment(employee_id=emp2.id, department_id=first_dept_id)
            session.add(link)
            await session.commit()

            respondent_id = str(emp1.id)
            target_id = str(emp2.id)

        assignment_data = {
            "respondent_id": respondent_id,
            "target_id": target_id
        }

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/sessions/{created_session['id']}/assignments",
            json=assignment_data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 201
        data = response.json()

        assert data["respondent_id"] == respondent_id
        assert data["target_id"] == target_id
        assert data["session_id"] == created_session["id"]

    @pytest.mark.asyncio
    async def test_create_assignment_different_departments(self, client: AsyncClient, authenticated_owner,
                                                           created_session, setup_database):
        """Попытка создать назначение для сотрудников из разных отделов"""
        test_session_local = setup_database

        from app.models.user import User
        from app.models.company import Employee, EmployeeDepartment, Department
        from app.core.security import get_password_hash
        from sqlalchemy import select
        from sqlalchemy.orm import selectinload
        from datetime import date

        async with test_session_local() as session:
            emp1 = (await session.execute(
                select(Employee)
                .options(selectinload(Employee.departments))
                .limit(1)
            )).scalar_one()

            new_dept = Department(
                company_id=emp1.company_id,
                name="Другой отдел",
                description="Тест"
            )
            session.add(new_dept)
            await session.flush()

            user2 = User(
                email="test_employee2@test.com",
                hashed_password=get_password_hash("TestPass123!"),
                full_name="Тестовый Сотрудник",
                role="employee",
                is_active=True
            )
            session.add(user2)
            await session.flush()

            emp2 = Employee(
                company_id=emp1.company_id,
                user_id=user2.id,
                role="employee",
                hire_date=date.today(),
                is_active=True
            )
            session.add(emp2)
            await session.flush()

            link2 = EmployeeDepartment(employee_id=emp2.id, department_id=new_dept.id)
            session.add(link2)
            await session.commit()

            respondent_id = str(emp1.id)
            target_id = str(emp2.id)

        assignment_data = {
            "respondent_id": respondent_id,
            "target_id": target_id
        }

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/sessions/{created_session['id']}/assignments",
            json=assignment_data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 400
        assert "отдел" in response.json()["detail"].lower()


class TestSurveyFill(TestSurveys):
    """Тесты прохождения опроса"""

    @pytest.mark.asyncio
    async def test_list_my_assignments(self, client: AsyncClient, authenticated_owner, created_session,
                                       setup_database):
        """Получение списка назначений для респондента"""
        test_session_local = setup_database

        from app.models.user import User
        from app.models.company import Employee, EmployeeDepartment
        from app.models.survey import SurveyAssignment
        from app.core.security import get_password_hash
        from sqlalchemy import select
        from datetime import date

        async with test_session_local() as session:
            emp1 = (await session.execute(
                select(Employee).options(selectinload(Employee.departments)).limit(1)
            )).scalar_one()

            respondent_user = User(
                email="respondent_list@test.com",
                hashed_password=get_password_hash("RespondPass1!"),
                full_name="Респондент Лист",
                role="employee",
                is_active=True
            )
            session.add(respondent_user)
            await session.flush()

            respondent_emp = Employee(
                company_id=emp1.company_id,
                user_id=respondent_user.id,
                role="employee",
                hire_date=date.today(),
                is_active=True
            )
            session.add(respondent_emp)
            await session.flush()

            first_dept_id = emp1.departments[0].id if emp1.departments else None
            link = EmployeeDepartment(employee_id=respondent_emp.id, department_id=first_dept_id)
            session.add(link)

            assignment = SurveyAssignment(
                session_id=created_session["id"],
                respondent_id=respondent_emp.id,
                target_id=emp1.id,
                status="pending"
            )
            session.add(assignment)
            await session.commit()

            respondent_email = respondent_user.email

        login_payload = {
            "email": respondent_email,
            "password": "RespondPass1!"
        }
        login_response = await client.post("/api/v1/auth/login", json=login_payload)
        assert login_response.status_code == 200
        respondent_token = login_response.json()["access_token"]
        respondent_headers = {"Authorization": f"Bearer {respondent_token}"}

        response = await client.get(
            f"/api/v1/companies/{authenticated_owner['company_id']}/me/assignments",
            headers=respondent_headers
        )

        assert response.status_code == 200
        data = response.json()

        assert isinstance(data, list)
        assert len(data) >= 1

        assignment_ids = [item["id"] for item in data]
        assert str(assignment.id) in assignment_ids

    @pytest.mark.asyncio
    async def test_submit_answer(self, client: AsyncClient, authenticated_owner, created_session, created_survey,
                                 setup_database):
        """Отправка ответа на вопрос — владелец не является респондентом"""
        test_session_local = setup_database

        from app.models.user import User
        from app.models.company import Employee, EmployeeDepartment
        from app.models.survey import SurveyAssignment, SurveyQuestion
        from app.core.security import get_password_hash
        from sqlalchemy import select
        from datetime import date

        async with test_session_local() as session:
            emp1 = (await session.execute(
                select(Employee).options(selectinload(Employee.departments)).limit(1)
            )).scalar_one()
            question = (await session.execute(select(SurveyQuestion).limit(1))).scalar_one()

            respondent_user = User(
                email="respondent@test.com",
                hashed_password=get_password_hash("RespondPass1!"),
                full_name="Респондент Тестовый",
                role="employee",
                is_active=True
            )
            session.add(respondent_user)
            await session.flush()

            respondent_emp = Employee(
                company_id=emp1.company_id,
                user_id=respondent_user.id,
                role="employee",
                hire_date=date.today(),
                is_active=True
            )
            session.add(respondent_emp)
            await session.flush()

            first_dept_id = emp1.departments[0].id if emp1.departments else None
            link = EmployeeDepartment(employee_id=respondent_emp.id, department_id=first_dept_id)
            session.add(link)

            assignment = SurveyAssignment(
                session_id=created_session["id"],
                respondent_id=respondent_emp.id,
                target_id=emp1.id,
                status="pending"
            )
            session.add(assignment)
            await session.commit()

            assignment_id = str(assignment.id)
            question_id = str(question.id)
            respondent_email = respondent_user.email

        answer_data = {
            "question_id": question_id,
            "numeric_value": 85.0
        }

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/assignments/{assignment_id}/answers",
            json=answer_data,
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 403


class TestSurveyAnalytics(TestSurveys):
    """Тесты аналитики"""

    @pytest.mark.asyncio
    async def test_calculate_results(self, client: AsyncClient, authenticated_owner, created_session, setup_database):
        """Расчет результатов сессии"""
        test_session_local = setup_database

        from app.models.survey import SurveySession, SessionStatus
        from sqlalchemy import select

        async with test_session_local() as session:
            sess = (await session.execute(
                select(SurveySession).where(SurveySession.id == created_session["id"])
            )).scalar_one()
            sess.status = SessionStatus.completed
            await session.commit()

        response = await client.post(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/analytics/sessions/{created_session['id']}/calculate",
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 200
        data = response.json()

        assert "message" in data
        assert "results_count" in data
        assert "results" in data

    @pytest.mark.asyncio
    async def test_get_session_statistics(self, client: AsyncClient, authenticated_owner, created_session,
                                          setup_database):
        """Получение статистики по сессии"""
        test_session_local = setup_database

        from app.models.survey import SurveySession, SessionStatus, SurveyAssignment, SurveyAnswer, SurveyQuestion, \
            SurveyResult
        from app.models.company import Employee, EmployeeDepartment
        from app.core.security import get_password_hash
        from app.models.user import User
        from sqlalchemy import select
        from datetime import date

        async with test_session_local() as session:
            sess = (await session.execute(
                select(SurveySession).where(SurveySession.id == created_session["id"])
            )).scalar_one()
            sess.status = SessionStatus.completed
            await session.flush()
            emp = (await session.execute(select(Employee).limit(1))).scalar_one()
            question = (await session.execute(select(SurveyQuestion).limit(1))).scalar_one()

            assignment = SurveyAssignment(
                session_id=created_session["id"],
                respondent_id=emp.id,
                target_id=emp.id,
                status="completed",
                completed_at=date.today()
            )
            session.add(assignment)
            await session.flush()

            answer = SurveyAnswer(
                assignment_id=assignment.id,
                question_id=question.id,
                numeric_value=85.0
            )
            session.add(answer)

            result = SurveyResult(
                session_id=created_session["id"],
                target_id=emp.id,
                average_score=85.0,
                total_respondents=1,
                completed_respondents=1,
                category_scores={"hard_skills": 85.0},
                is_anonymous_safe=False
            )
            session.add(result)
            await session.commit()

        response = await client.get(
            f"/api/v1/companies/{authenticated_owner['company_id']}/surveys/analytics/sessions/{created_session['id']}",
            headers=authenticated_owner["headers"]
        )

        assert response.status_code == 200
        data = response.json()

        assert "session_id" in data
        assert "total_assignments" in data
        assert "completed_assignments" in data