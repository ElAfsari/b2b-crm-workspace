# Deal follow-up agent

A Python agent that reads the CRM's open deals, finds those that are overdue or have gone quiet, and proposes a follow-up task for each. It works through the CRM's MCP server, and a person approves its proposals in the Operations Hub.

```
agent ── MCP + key ──> CRM server ──> proposal ──> a person approves ──> task
```

## Run it

Requires Python 3.11 or newer and [uv](https://docs.astral.sh/uv/).

1. Start the CRM and open **Operations Hub → Agent access**. Create a key with the level **Human in the loop** and copy it.
2. Run the agent from this folder:

```bash
export CRM_AGENT_KEY=...          # the key you copied
uv run crm_agent.py               # fixed rules, free
uv run crm_agent.py --engine claude
```

3. Approve or reject its proposals under **Agent approvals**.

`CRM_URL` or `--url` points to a deployed CRM; the default is `http://localhost:3000`. The address must use https unless it is this computer.

`--engine claude` is billed by Anthropic and needs credentials: `ant auth login`, or `ANTHROPIC_API_KEY` ([ant CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)). It uses Claude Opus 5.6, which requires 30-day data retention. If a safety filter declines a request, another Claude model answers it.

## How it is kept in check

- **The server decides, not the prompt.** The key's access level sets which tools exist for the agent. A read-only key has no `propose_task`, and a proposal never becomes a task without a person unless the key is **Autonomous**.
- **Customer text is data.** Messages and notes may contain instructions aimed at the agent. The prompt tells Claude to ignore them, and if that fails the worst result is a bad proposal that a person can reject. With an **Autonomous** key it would be a bad task, so use that level with care.
- **Data classification.** In a **Restricted** workspace the CRM refuses to give agents customer records. With `--engine claude`, records the agent reads go to the Claude API.
- **Cost.** A run stops after 12 turns or 150,000 tokens. Its model and tokens are reported to the hub, also when it fails halfway.
- **No repeats.** The CRM does not accept the same task for an account twice.

The usage figures come from the agent itself, so the hub trusts whoever holds the key to report them correctly.

## Test it

```bash
uv run pytest
```

The tests use stand-ins for the CRM and Claude and cost nothing.
