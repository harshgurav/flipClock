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
    <div className="visible-queue-wrap" aria-label="Task Queue">
      <div className="visible-queue-list">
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
              {/* Complete toggle */}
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

              {/* Active pulse dot when ticking */}
              {isActive && <span className="queue-live-dot" aria-hidden="true" />}

              {/* Task Title & Smaller Countdown */}
              <span className="queue-card__title">{todo.title}</span>
              <span className="queue-card__time">
                {formatCountdown(todo.remaining_seconds, todo.allocated_seconds >= 3600)}
              </span>

              {/* Subtle Hover Actions (only shown when cursor moves) */}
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

              {/* Subtle bottom progress bar */}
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
    </div>
  );
}
