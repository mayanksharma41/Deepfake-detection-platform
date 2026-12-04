from typing import TypedDict, Optional, List, Dict, Any
from app.agents.legal_agent import match_sections

class CaseState(TypedDict):
    case_id: str
    status: str
    evidence_collected: bool
    legal_reviewed: bool
    awaiting_interrupt: Optional[str]
    is_intimate: bool
    is_minor: bool
    platform: str
    applicable_sections: List[str]

# Node Stubs
def triage_node(state: CaseState) -> CaseState:
    print(f"Triage for case {state.get('case_id')}")
    state['status'] = "triaged"
    return state

def detection_node(state: CaseState) -> CaseState:
    print(f"Detection for case {state.get('case_id')}")
    state['status'] = "detection_complete"
    return state

def evidence_node(state: CaseState) -> CaseState:
    print(f"Evidence for case {state.get('case_id')}")
    state['evidence_collected'] = True
    return state

def legal_node(state: CaseState) -> CaseState:
    print(f"Legal for case {state.get('case_id')}")
    is_intimate = state.get('is_intimate', False)
    is_minor = state.get('is_minor', False)
    platform = state.get('platform', 'unknown')
    
    sections_result = match_sections(is_intimate, is_minor, "deepfake", platform)
    state['legal_reviewed'] = True
    state['applicable_sections'] = sections_result["sections"]
    return state

def notify_node(state: CaseState) -> CaseState:
    print(f"Notify for case {state.get('case_id')}")
    state['status'] = "notification_sent"
    return state

def build_graph():
    from langgraph.graph import StateGraph, END
    workflow = StateGraph(CaseState)
    
    workflow.add_node("triage", triage_node)
    workflow.add_node("detection", detection_node)
    workflow.add_node("evidence", evidence_node)
    workflow.add_node("legal", legal_node)
    workflow.add_node("notify", notify_node)
    
    workflow.set_entry_point("triage")
    workflow.add_edge("triage", "detection")
    workflow.add_edge("detection", "evidence")
    workflow.add_edge("evidence", "legal")
    workflow.add_edge("legal", "notify")
    workflow.add_edge("notify", END)
    
    app = workflow.compile()
    return app
