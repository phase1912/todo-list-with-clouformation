import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

// When VITE_API_URL is empty the app uses relative URLs — works behind ALB
const API = import.meta.env.VITE_API_URL || '';

function App() {
  const [todos, setTodos] = useState([]);
  const [title, setTitle] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  async function loadTodos() {
    try {
      const res = await fetch(`${API}/api/todos`);
      if (!res.ok) throw new Error('Failed to load');
      setTodos(await res.json());
      setError('');
    } catch (err) {
      setError(`Cannot connect to API: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function addTodo(e) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const res = await fetch(`${API}/api/todos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() }),
      });
      if (!res.ok) throw new Error('Failed to save');
      const todo = await res.json();
      setTodos((prev) => [todo, ...prev]);
      setTitle('');
      inputRef.current?.focus();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleTodo(id, completed) {
    try {
      const res = await fetch(`${API}/api/todos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !completed }),
      });
      if (!res.ok) throw new Error('Failed to update');
      const updated = await res.json();
      setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteTodo(id) {
    try {
      await fetch(`${API}/api/todos/${id}`, { method: 'DELETE' });
      setTodos((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  async function clearCompleted() {
    const completed = todos.filter((t) => t.completed);
    await Promise.all(completed.map((t) => fetch(`${API}/api/todos/${t.id}`, { method: 'DELETE' })));
    setTodos((prev) => prev.filter((t) => !t.completed));
  }

  useEffect(() => {
    loadTodos();
  }, []);

  const filtered = todos.filter((t) => {
    if (filter === 'active') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  const activeCount = todos.filter((t) => !t.completed).length;
  const completedCount = todos.filter((t) => t.completed).length;

  return (
    <main>
      <header className="app-header">
        <h1>
          <span className="icon">&#10003;</span> Todo List
        </h1>
        <p className="subtitle">Stay organized, get things done</p>
      </header>

      <div className="app-container">
        <form className="add-form" onSubmit={addTodo}>
          <input
            ref={inputRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be done?"
            maxLength={255}
            autoFocus
          />
          <button type="submit" disabled={!title.trim()}>
            Add
          </button>
        </form>

        {error && <div className="error-banner">{error}</div>}

        {todos.length > 0 && (
          <div className="toolbar">
            <div className="filters">
              {['all', 'active', 'completed'].map((f) => (
                <button
                  key={f}
                  className={`filter-btn ${filter === f ? 'active' : ''}`}
                  onClick={() => setFilter(f)}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
            <div className="stats">
              <span className="stat">{activeCount} left</span>
              {completedCount > 0 && (
                <button className="clear-btn" onClick={clearCompleted}>
                  Clear done
                </button>
              )}
            </div>
          </div>
        )}

        <ul className="todo-list">
          {loading && <li className="empty-state">Loading...</li>}

          {!loading && filtered.length === 0 && (
            <li className="empty-state">
              {todos.length === 0
                ? 'No todos yet. Add one above!'
                : 'No matching todos'}
            </li>
          )}

          {filtered.map((todo) => (
            <li key={todo.id} className={`todo-item ${todo.completed ? 'done' : ''}`}>
              <button
                className="checkbox"
                onClick={() => toggleTodo(todo.id, todo.completed)}
                aria-label={todo.completed ? 'Mark as active' : 'Mark as complete'}
              >
                {todo.completed && <span className="check-icon">&#10003;</span>}
              </button>
              <span className="todo-title">{todo.title}</span>
              <button
                className="delete-btn"
                onClick={() => deleteTodo(todo.id)}
                aria-label="Delete todo"
              >
                &times;
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
