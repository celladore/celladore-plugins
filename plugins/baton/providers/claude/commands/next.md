---
description: Show the next startable Baton task for a project, without claiming it
argument-hint: "[project name or id]"
---

# /celladore-baton-taskgraph:next

Find the next task worth starting in Baton. This is read-only: it never claims, moves or edits a task.

1. Check that the connection exposes `list_projects`, `what_is_next` and `get_task`. If not, report the missing capability and do not claim to have ranked tasks. For OAuth use `get_current_user` to establish the caller.
2. If `$ARGUMENTS` names a project, resolve it with `list_projects` (match by name or id). If it names none, use the project that matches the current repository, and ask if more than one could fit. Retain its canonical UUID; an inaccessible/empty project list is not a task-free board.
3. Call `what_is_next` with that project UUID and `audience: agent` (or `human` if the user requested human work).
4. Call `get_task` with the top result's full task UUID, and read its checklist, gates, agent messages and comment summary. If there is no recommendation, say so rather than invent one.
5. Reply with the task's title and short id, why it ranks first, any unmet gates or open decisions, and the first concrete step. Mention the runner-up in one line.

Do not call `task_notify`, `update_task`, `move_task` or any lease tool from this command. If the user then wants to take the task, follow the baton-workflow skill.
