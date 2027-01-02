import asyncio
import json
from types import SimpleNamespace as Obj

import pytest

from crm_agent import MAX_RUN_TOKENS, AgentError, Crm, connect, run, task_by_rules

TODAY = "2027-01-02"


def deal(**changes):
    return {
        "account_id": "a1", "account": "Acme", "title": "Order", "value_eur": 24000, "stage": "Proposal",
        "close_date": "2027-02-01", "days_overdue": 0, "days_since_contact": 3,
        "unfinished_tasks": [], "pending_proposals": [], **changes,
    }  # fmt: skip


class Session:
    """Stands in for the CRM's MCP server."""

    def __init__(self, deals, may_propose=True):
        self.deals, self.calls = deals, []
        names = ["list_open_deals", "account_history", "record_run", "operations_report"]
        self.tools = [Obj(name=n, description=n, input_schema={"type": "object"}) for n in names + ["propose_task"] * may_propose]

    async def call_tool(self, name, arguments):
        self.calls.append((name, arguments))
        answers = {"list_open_deals": {"today": TODAY, "deals": self.deals}, "propose_task": {"status": "Pending"}}
        text = json.dumps(answers.get(name, {}))
        return Obj(content=[Obj(type="text", text=text)], is_error=False)

    def called(self, name):
        return [arguments for called, arguments in self.calls if called == name]


class Claude:
    """Stands in for the paid API: gives prepared answers and keeps the requests."""

    def __init__(self, *answers):
        self.answers, self.requests = list(answers), []
        self.beta = Obj(messages=self)

    async def create(self, **request):
        self.requests.append({**request, "messages": list(request["messages"])})
        return self.answers.pop(0)


def says(*content, stop="end_turn", tokens=100):
    return Obj(content=list(content), stop_reason=stop, model="claude-test", usage=Obj(input_tokens=tokens, output_tokens=10))


def uses(name, **arguments):
    return Obj(type="tool_use", id="t1", name=name, input=arguments)


def start(session, engine, client=None):
    return asyncio.run(run(Crm(session, session.tools), engine, client))


def test_rules_pick_overdue_and_quiet_deals_only():
    assert task_by_rules(deal(), TODAY) is None
    assert task_by_rules(deal(days_overdue=5, unfinished_tasks=["Call"]), TODAY) is None
    assert task_by_rules(deal(days_overdue=5, pending_proposals=["Call"]), TODAY) is None
    overdue = task_by_rules(deal(days_overdue=5), TODAY)
    assert (overdue["priority"], overdue["due"]) == ("High", "2027-01-03")
    assert "€24,000" in overdue["reason"]
    assert task_by_rules(deal(days_since_contact=14), TODAY)["priority"] == "Medium"
    assert "No contact" in task_by_rules(deal(days_since_contact=None), TODAY)["reason"]


def test_rules_propose_and_report_a_free_run():
    session = Session([deal(days_overdue=5), deal()])
    assert "2 open deals, 1 need attention" in start(session, "rules")
    assert len(session.called("propose_task")) == 1
    assert session.called("record_run") == [{"model": "", "input_tokens": 0, "output_tokens": 0}]


def test_a_read_only_key_gets_suggestions():
    session = Session([deal(days_overdue=5)], may_propose=False)
    assert "Suggestion only" in start(session, "rules")
    assert not session.called("propose_task")


def test_claude_uses_the_tools_and_its_tokens_are_reported():
    session = Session([deal(days_overdue=5)])
    claude = Claude(says(uses("list_open_deals"), stop="tool_use"), says(Obj(type="text", text="Done")))
    assert start(session, "claude", claude) == "Done"
    assert {tool["name"] for tool in claude.requests[0]["tools"]} == {"list_open_deals", "account_history", "propose_task"}
    assert claude.requests[1]["messages"][-1]["content"][0]["tool_use_id"] == "t1"
    assert session.called("record_run") == [{"model": "claude-test", "input_tokens": 200, "output_tokens": 20}]


def test_claude_cannot_call_other_tools():
    session = Session([])
    claude = Claude(says(uses("record_run", model="x"), stop="tool_use"), says(Obj(type="text", text="Done")))
    start(session, "claude", claude)
    assert claude.requests[1]["messages"][-1]["content"][0]["is_error"]
    assert len(session.called("record_run")) == 1


@pytest.mark.parametrize(
    ("answer", "message"),
    [
        (says(uses("propose_task"), stop="refusal"), "refusal"),
        (says(uses("propose_task"), stop="tool_use", tokens=MAX_RUN_TOKENS), "limit"),
    ],
)
def test_a_stopped_run_calls_no_tool_but_reports_its_cost(answer, message):
    session = Session([])
    with pytest.raises(AgentError, match=message):
        start(session, "claude", Claude(answer))
    assert [name for name, _ in session.calls] == ["record_run"]


def test_the_key_is_not_sent_over_plain_http():
    async def attempt():
        async with connect("http://crm.example.com", "key"):
            pass

    with pytest.raises(AgentError, match="https"):
        asyncio.run(attempt())
