import React from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { formatCountdown } from '../utils/timeUtils';

export default function TaskQueueStrip({
  todos,
  uiVisible,
  onToggleQueueItem,
  onCompleteTodo,
  onResetTodo,
  onDeleteTodo
}) {
  if (!todos || todos.length === 0) return null;

  return (
    <aside className="right-queue-rail" aria-label="Task Queue">
      <div className="right-queue-list">
        {todos.map((todo) => {
          const isActive = todo.status === 'active';
          const isDone = todo.status === 'completed';
          const elapsedPct =
            todo.allocated_seconds > 0
              ? Math.min(
                  100,
                  Math.max(
                    0,
                    ((todo.allocated_seconds - todo.remaining_seconds) / todo.allocated_seconds) * 100
                  )
                )
              : 0;

          return (
            <div
              key={todo.id}
              className={`queue-card ${isActive ? 'is-running' : ''} ${isDone ? 'is-done' : ''}`}
              onClick={() => {
                if (!isDone) onToggleQueueItem(todo);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isDone) {
                  e.preventDefault();
                  onToggleQueueItem(todo);
                }
              }}
              title={
                isDone
                  ? `${todo.title} (Completed)`
                  : isActive
                  ? 'Click to pause this queue timer'
                  : 'Click to start this queue timer (pauses other queue timers)'
              }
            >
              <div className="queue-card__left">
                <button
                  type="button"
                  className={`queue-check ${isDone ? 'checked' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCompleteTodo(todo);
                  }}
                  title={isDone ? 'Mark unfinished' : 'Mark done'}
                >
                  {isDone && <Check size={10} />}
                </button>

                {isActive && <span className="queue-live-dot" aria-hidden="true" />}

                <span className="queue-card__title">{todo.title}</span>
              </div>

              <div className="queue-card__right">
                <span className="queue-card__time">
                  {formatCountdown(todo.remaining_seconds, todo.allocated_seconds >= 3600)}
                </span>

                {uiVisible && (
                  <div
                    className="queue-card__actions"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="queue-micro-btn"
                      onClick={() => onResetTodo(todo.id)}
                      title="Reset task timer"
                    >
                      <RotateCcw size={11} />
                    </button>
                    <button
                      type="button"
                      className="queue-micro-btn"
                      onClick={() => onDeleteTodo(todo.id)}
                      title="Remove from queue"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
              </div>

              <div className="queue-card__progress">
                <div
                  className="queue-card__progress-fill"
                  style={{ width: `${isDone ? 100 : elapsedPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
