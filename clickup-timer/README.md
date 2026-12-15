# clickup-timer

A line under the prompt with the ClickUp task you are tracking time on, and for how long.

```
(｡•_•｡) Fix login redirect · 1h 23m
```

The face is the mod's opinion of whether what you ask Claude looks like that task. It starts neutral, turns happy when your prompts match the task, and sad when they look like other work:

```
(｡◕‿◕｡) Fix login redirect · 1h 23m
(｡•́︿•̀｡) Fix login redirect · 1h 23m · is this what you are working on?
```

A timer that has run eight hours or more was probably forgotten, so the line asks, whatever the face was:

```
(｡•́︿•̀｡) Fix login redirect · 9h 40m · did you forget to stop it?
```

With no timer running there is nothing to judge, and the line says so, which is the reminder to start one:

```
⏱ no ClickUp timer running
```

Each prompt you type while a timer runs is judged by Claude's small fast model against the task's name, together with your two prompts before it and the name of the folder you are working in. That is one short model call per prompt, counted in the session's cost; with no timer running nothing is judged. It is a guess from the task's name alone, so a vague task name gets vague verdicts, and a "cannot tell" leaves the face as it was.

It asks ClickUp's API once a minute, so starting, stopping or switching a timer shows up to a minute late. That check runs in the mod, not through Claude, and uses no tokens.

If you keep working with no timer, the third prompt you type raises a toast saying so, once. It is said again only after a timer has run and stopped.

## Setup

```
/plugin install clickup-timer --marketplace DarineElKhatib/claude-code-clickup-mods
```

Installing asks for your **ClickUp API token**: in ClickUp, your avatar > Settings > Apps > API Token. It starts with `pk_` and is kept in your system's secure storage.

The workspace is looked up from the token, once per session. If the token sees several workspaces, the first one is used.

If the line reads `ClickUp answered 401`, the token is wrong.

## /timer

The line only reads the running timer. To answer the sad face without leaving the terminal:

```
/timer stop
/timer 86abc123
/timer https://app.clickup.com/t/86abc123
```

`/timer stop` stops the running timer. `/timer` with a task id or a task's link starts a timer on that task; a custom id such as `DEV-123` works too. These two are the only things the mod writes to ClickUp, and only when you type them.

## /today

If you write a daily plan as a ClickUp task in the status `daily plan`, `/today` finds and prints the latest one due by today, with the task you are tracking time on marked:

```
Form Submission - #2026-12-07 · https://app.clickup.com/t/abc
· 09:30 - 10:15  Check why forecasting does so many runs [86abc123]
▶ 10:15 - 11:30  Step 4: links design decisions [86abc456]
Fallback: Deployment and validation [86abc789]; Test transcript signals [86abd012]; Charts [86abd345] (+24 more)
```

The id in brackets after an entry is its task's: `/timer 86abc123` starts the timer on it.

There is nothing to set up. The plan is the task assigned to you, in the status `daily plan`, with the latest due date up to today, wherever in the workspace it is, so before today's is written you see the last one. The mark goes by the task links in the plan, so a timer on a task the plan does not link, such as a subtask, marks nothing. Blocks are the description's `HH:MM - HH:MM: ...` lines and fallback tasks its bullets; a description written any other way is printed as it is.

## Developing

```
claude plugin test clickup-timer
claude plugin validate clickup-timer
```

Both run from the repository's root. The types for `claude-code` that `tsconfig.json` extends are not in the repository: Claude Code writes them to `.claude-plugin/types/` when it loads the plugin, for example with `claude --plugin-dir clickup-timer`.
