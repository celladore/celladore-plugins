---
description: Show the next startable Baton task for a project, without claiming it
argument-hint: "[project name or id]"
---

# /celladore-baton-taskgraph:next

Find the next task worth starting in Baton. This is read-only: it never claims, moves or edits a task.

1. If `$ARGUMENTS` names a project, resolve it with `list_projects` (match by name or id). If it names none, use the project that matches the current repository, and ask if more than one could fit.
2. Call `what_is_next` for that project.
3. Call `get_task` on the top result, and read its checklist, gates and agent messages.
4. Reply with the task's title and short id, why it ranks first, any unmet gates or open decisions, and the first concrete step. Mention the runner-up in one line.

Do not call `task_notify`, `update_task`, `move_task` or any lease tool from this command. If the user then wants to take the task, follow the baton-workflow skill.
