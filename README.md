# claude-code-clickup-mods

Plugins that bring ClickUp into Claude Code.

| Plugin | What it does |
| --- | --- |
| `clickup-timer` | A line under the prompt with the ClickUp task you are tracking time on and for how long, checked once a minute. A face beside it that is happy while your prompts look like that task and sad when they do not. Needs a ClickUp API token, see [clickup-timer/README.md](clickup-timer/README.md). |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install clickup-timer --marketplace DarineElKhatib/claude-code-clickup-mods
```

Answer `y` to add the marketplace, then choose a scope (the user scope is first).

From a shell:

```
claude plugin install clickup-timer --marketplace DarineElKhatib/claude-code-clickup-mods
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `DarineElKhatib/claude-code-clickup-mods`, then Add plugin.

## Licence

MIT, see [LICENSE](LICENSE).
