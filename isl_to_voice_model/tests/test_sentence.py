"""
Unit tests for Sentence Buffer and Phrasing.
"""

import unittest
import time
from backend.sentence import SentenceBuffer


class TestSentenceBuffer(unittest.TestCase):

    def setUp(self):
        self.buf = SentenceBuffer(max_tokens=5, debounce_window_sec=0.5)

    def test_token_addition_and_debounce(self):
        """Consecutive duplicate tokens added within debounce window must be suppressed."""
        added_1 = self.buf.add_token("HELLO", 0.95)
        self.assertTrue(added_1)
        self.assertEqual(len(self.buf.tokens), 1)

        # Immediate duplicate
        added_dup = self.buf.add_token("HELLO", 0.95)
        self.assertFalse(added_dup)
        self.assertEqual(len(self.buf.tokens), 1)

        # Different token should be added
        added_2 = self.buf.add_token("WATER", 0.90)
        self.assertTrue(added_2)
        self.assertEqual(len(self.buf.tokens), 2)

    def test_idiomatic_phrasing(self):
        """Known ISL concept combinations should render natural spoken sentences."""
        self.buf.add_token("WATER", 0.95)
        self.buf.add_token("PLEASE", 0.95)
        phrase = self.buf.render_spoken_sentence()
        self.assertEqual(phrase, "Please give me some water.")

    def test_emergency_and_doctor_phrasing(self):
        """Emergency and doctor call phrasing combinations."""
        self.buf.clear()
        self.buf.add_token("DOCTOR", 0.95)
        self.buf.add_token("PLEASE", 0.95)
        self.assertEqual(self.buf.render_spoken_sentence(), "Please call a doctor.")

        self.buf.clear()
        self.buf.add_token("HELP", 0.95)
        self.buf.add_token("EMERGENCY", 0.95)
        self.assertEqual(self.buf.render_spoken_sentence(), "Help, this is an emergency!")

    def test_question_inflection(self):
        """Where/Time combinations should produce grammatically formed questions."""
        self.buf.clear()
        self.buf.add_token("WHERE", 0.95)
        self.buf.add_token("WATER", 0.95)
        self.assertEqual(self.buf.render_spoken_sentence(), "Where can I find water?")

        self.buf.clear()
        self.buf.add_token("TIME", 0.95)
        self.buf.add_token("WHERE", 0.95)
        self.assertEqual(self.buf.render_spoken_sentence(), "What time is it?")

    def test_delete_and_clear(self):
        """Token deletion and buffer clearing."""
        self.buf.add_token("YES", 0.9)
        self.buf.add_token("NO", 0.9)
        self.assertEqual(len(self.buf.tokens), 2)

        del_token = self.buf.delete_last_token()
        self.assertEqual(del_token["sign_id"], "NO")
        self.assertEqual(len(self.buf.tokens), 1)

        self.buf.clear()
        self.assertEqual(len(self.buf.tokens), 0)
        self.assertEqual(self.buf.render_spoken_sentence(), "")


if __name__ == "__main__":
    unittest.main()
