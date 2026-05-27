from fastapi import APIRouter, HTTPException

from src import database as db
from src.schemas import TodoCreate, TodoResponse, TodoUpdate

router = APIRouter(prefix="/api/todos")


@router.get("", response_model=list[TodoResponse])
async def list_todos():
    rows = await db.pool.fetch(
        "SELECT id, title, completed, created_at FROM todos ORDER BY created_at DESC"
    )
    return [dict(r) for r in rows]


@router.post("", response_model=TodoResponse, status_code=201)
async def create_todo(body: TodoCreate):
    row = await db.pool.fetchrow(
        "INSERT INTO todos (title) VALUES ($1) RETURNING id, title, completed, created_at",
        body.title,
    )
    return dict(row)


@router.patch("/{todo_id}", response_model=TodoResponse)
async def update_todo(todo_id: int, body: TodoUpdate):
    existing = await db.pool.fetchrow("SELECT id FROM todos WHERE id = $1", todo_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Todo not found")

    sets, values, idx = [], [], 1
    if body.title is not None:
        sets.append(f"title = ${idx}")
        values.append(body.title)
        idx += 1
    if body.completed is not None:
        sets.append(f"completed = ${idx}")
        values.append(body.completed)
        idx += 1

    if not sets:
        raise HTTPException(status_code=400, detail="Nothing to update")

    values.append(todo_id)
    query = f"UPDATE todos SET {', '.join(sets)} WHERE id = ${idx} RETURNING id, title, completed, created_at"
    row = await db.pool.fetchrow(query, *values)
    return dict(row)


@router.delete("/{todo_id}", status_code=204)
async def delete_todo(todo_id: int):
    result = await db.pool.execute("DELETE FROM todos WHERE id = $1", todo_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Todo not found")
