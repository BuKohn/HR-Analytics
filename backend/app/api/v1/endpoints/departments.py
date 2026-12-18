import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List

from app.core.database import get_db
from app.core.security import check_company_ownership, check_owner_or_hr
from app.schemas.department import DepartmentCreate, DepartmentUpdate, DepartmentResponse
from app.models.user import User
from app.services.department import DepartmentService
from app.models.company import Company, Department, Employee

router = APIRouter(prefix="/companies/{company_id}/departments", tags=["Отделы"])

@router.get("/", response_model=List[DepartmentResponse])
async def list_departments(company_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                           current_user: User = Depends(check_owner_or_hr)
):
    """Получить все отделы компании с parent_id для построения дерева"""
    result = await db.execute(
        select(Department)
        .where(Department.company_id == company_id)
        .order_by(Department.name)
    )
    departments = result.scalars().all()
    return departments


@router.get("/tree", response_model=List[DepartmentResponse])
async def get_departments_tree(company_id: uuid.UUID,  db: AsyncSession = Depends(get_db),
                               current_user: User = Depends(check_owner_or_hr)
):
    """Получить отделы в формате дерева (с вложенными children)"""
    result = await db.execute(
        select(Department)
        .where(Department.company_id == company_id, Department.parent_id.is_(None))
        .options(selectinload(Department.children))
        .order_by(Department.name)
    )
    return result.scalars().all()

@router.post("/", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
async def create_department(company_id: uuid.UUID, dept_in: DepartmentCreate, db: AsyncSession = Depends(get_db),
                            current_company: Company = Depends(check_company_ownership)):
    try:
        new_dept = await DepartmentService.create_department(
            db, company_id, dept_in.name, dept_in.description, dept_in.parent_id)
        return new_dept
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

@router.put("/{department_id}", response_model=DepartmentResponse)
async def update_department(company_id: uuid.UUID, department_id: uuid.UUID, dept_in: DepartmentUpdate, db: AsyncSession = Depends(get_db),
                            current_company: Company = Depends(check_company_ownership)):
    try:
        update_data = dept_in.model_dump(exclude_unset=True)
        updated_dept = await DepartmentService.update_department(db, department_id, company_id, update_data)
        return updated_dept
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))

@router.delete("/{department_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_department(company_id: uuid.UUID, department_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                            current_company: Company = Depends(check_company_ownership)):
    try:
        await DepartmentService.delete_department(db, department_id, company_id)
        return None
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))