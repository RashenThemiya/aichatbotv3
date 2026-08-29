import json
import unittest
from types import SimpleNamespace

from app.services.rag_engine import RAGEngine


class _FakeCompletions:
    def __init__(self, payload):
        self.payload = payload

    def create(self, **_kwargs):
        message = SimpleNamespace(content=json.dumps(self.payload))
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


class RagClarificationSelectionTests(unittest.TestCase):
    def make_engine(self, payload):
        engine = RAGEngine.__new__(RAGEngine)
        engine.openai = SimpleNamespace(
            chat=SimpleNamespace(completions=_FakeCompletions(payload))
        )
        return engine

    def test_generated_option_payload_is_a_confirmed_selection(self):
        engine = self.make_engine({
            "intent": "recommendation",
            "scenario_summary": "Customer wants a cake",
            "sufficient": False,
            "clarification_question": "Which product do you mean?",
            "clarification_options": [
                {"label": "Corporate Logo Cake", "message": "Are you asking about it?"}
            ],
            "no_more_information": False,
        })

        result = engine._analyze_request("I need a cake", [])

        self.assertEqual(
            result["clarification_options"][0]["message"],
            "Selected option: Corporate Logo Cake",
        )

    def test_clicked_option_cannot_trigger_another_pre_retrieval_question(self):
        engine = self.make_engine({
            "intent": "recommendation",
            "scenario_summary": "Corporate Logo Cake",
            "sufficient": False,
            "clarification_question": "Do you mean a corporate cake?",
            "clarification_options": [
                {"label": "Yes", "message": "Are you asking about a corporate cake?"}
            ],
            "no_more_information": False,
        })

        result = engine._analyze_request("Selected option: Corporate Logo Cake", [])

        self.assertTrue(result["sufficient"])
        self.assertEqual(result["clarification_question"], "")
        self.assertEqual(result["clarification_options"], [])


if __name__ == "__main__":
    unittest.main()
