import pytest
from backend.app.core.semantic_extractor import semantic_extractor
from backend.app.core.isl_rules import isl_realization_engine
from backend.app.core.validator import validator

GOLDEN_TEST_CASES = [
    # 1. Greetings & Social
    {"input": "Hello", "expected_supported": True, "contains_signs": ["SIGN_00001"]},
    {"input": "Good morning", "expected_supported": True, "contains_signs": ["SIGN_00002", "SIGN_00003"]},
    {"input": "Thank you", "expected_supported": True, "contains_signs": ["SIGN_00006"]},
    {"input": "Please", "expected_supported": True, "contains_signs": ["SIGN_00007"]},
    {"input": "Sorry", "expected_supported": True, "contains_signs": ["SIGN_00008"]},
    {"input": "Welcome", "expected_supported": True, "contains_signs": ["SIGN_00009"]},
    {"input": "I understand", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00046"]},
    {"input": "I do not understand", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00046", "SIGN_00011"]},
    {"input": "How are you", "expected_supported": True, "contains_signs": ["SIGN_00018", "SIGN_00024"]},
    {"input": "See you later", "expected_supported": True, "contains_signs": ["SIGN_00059", "SIGN_00024", "SIGN_00039"]},

    # 2. Identity & Introduction
    {"input": "What is your name", "expected_supported": True, "contains_signs": ["SIGN_00025", "SIGN_00020", "SIGN_00013"]},
    {"input": "Who are you", "expected_supported": True, "contains_signs": ["SIGN_00024", "SIGN_00014"]},
    {"input": "I am a student", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00107"]},
    {"input": "I am a teacher", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00106"]},
    {"input": "I am a doctor", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00108"]},
    {"input": "This is my friend", "expected_supported": True, "contains_signs": ["SIGN_00023", "SIGN_00099"]},
    {"input": "I live here", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00032", "SIGN_00068"]},
    {"input": "I work here", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00032", "SIGN_00055"]},
    {"input": "I study here", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00032", "SIGN_00056"]},

    # 3. Questions
    {"input": "What do you want", "expected_supported": True, "contains_signs": ["SIGN_00024", "SIGN_00042", "SIGN_00013"]},
    {"input": "Where are you going", "expected_supported": True, "contains_signs": ["SIGN_00024", "SIGN_00047", "SIGN_00015"]},
    {"input": "Where is the bathroom", "expected_supported": True, "contains_signs": ["SIGN_00078", "SIGN_00015"]},
    {"input": "Where is the hospital", "expected_supported": True, "contains_signs": ["SIGN_00075", "SIGN_00015"]},
    {"input": "Where is the school", "expected_supported": True, "contains_signs": ["SIGN_00071", "SIGN_00015"]},
    {"input": "Who is the teacher", "expected_supported": True, "contains_signs": ["SIGN_00106", "SIGN_00014"]},
    {"input": "What time is it", "expected_supported": True, "contains_signs": ["SIGN_00094", "SIGN_00013"]},
    {"input": "Can you help me", "expected_supported": True, "contains_signs": ["SIGN_00024", "SIGN_00062"]},

    # 4. Needs & Requests
    {"input": "I want water", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00087", "SIGN_00042"]},
    {"input": "I need help", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00062", "SIGN_00043"]},
    {"input": "I want food", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00088", "SIGN_00042"]},
    {"input": "Please wait", "expected_supported": True, "contains_signs": ["SIGN_00007", "SIGN_00050"]},
    {"input": "Please come here", "expected_supported": True, "contains_signs": ["SIGN_00007", "SIGN_00134"]},
    {"input": "Please go there", "expected_supported": True, "contains_signs": ["SIGN_00007", "SIGN_00135"]},
    {"input": "I want to drink water", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00087", "SIGN_00052", "SIGN_00042"]},
    {"input": "I want to eat", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00051", "SIGN_00042"]},
    {"input": "I am tired", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00126"]},
    {"input": "I am sick", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00127"]},

    # 5. Location & Directions
    {"input": "The bathroom is there", "expected_supported": True, "contains_signs": ["SIGN_00078", "SIGN_00033"]},
    {"input": "The hospital is here", "expected_supported": True, "contains_signs": ["SIGN_00075", "SIGN_00032"]},
    {"input": "I am at home", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00073"]},
    {"input": "The bus is here", "expected_supported": True, "contains_signs": ["SIGN_00081", "SIGN_00032"]},

    # 6. Time & Days
    {"input": "I will come tomorrow", "expected_supported": True, "contains_signs": ["SIGN_00036", "SIGN_00021", "SIGN_00048"]},
    {"input": "I came yesterday", "expected_supported": True, "contains_signs": ["SIGN_00037", "SIGN_00021", "SIGN_00048"]},
    {"input": "I am busy today", "expected_supported": True, "contains_signs": ["SIGN_00035", "SIGN_00021", "SIGN_00129"]},
    {"input": "Start now", "expected_supported": True, "contains_signs": ["SIGN_00034", "SIGN_00132"]},
    {"input": "Finish later", "expected_supported": True, "contains_signs": ["SIGN_00039", "SIGN_00133"]},

    # 7. Daily Actions, Concept Bridging & Multi-Clause Sentences
    {"input": "I eat food", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00088", "SIGN_00051"]},
    {"input": "I drink water", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00087", "SIGN_00052"]},
    {"input": "I read a book", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00091", "SIGN_00057"]},
    {"input": "I call my friend", "expected_supported": True, "contains_signs": ["SIGN_00023", "SIGN_00099", "SIGN_00070"]},
    {"input": "I will go to school tomorrow and meet my friend", "expected_supported": True, "contains_signs": ["SIGN_00036", "SIGN_00071", "SIGN_00047", "SIGN_00099", "SIGN_00069"]},
    {"input": "Please sit here and wait", "expected_supported": True, "contains_signs": ["SIGN_00007", "SIGN_00032", "SIGN_00227", "SIGN_00050"]},
    {"input": "I am very angry", "expected_supported": True, "contains_signs": ["SIGN_00021", "SIGN_00237", "SIGN_00238"]},
    {"input": "He is furious", "expected_supported": True, "contains_signs": ["SIGN_00026", "SIGN_00238"]},
    {"input": "Do you need any help", "expected_supported": True, "contains_signs": ["SIGN_00024", "SIGN_00062", "SIGN_00043"]},
    {"input": "I wake up early every morning and eat breakfast before I go to school with my friends", "expected_supported": True, "contains_signs": ["SIGN_00283", "SIGN_00003", "SIGN_00021", "SIGN_00277", "SIGN_00054", "SIGN_00279", "SIGN_00051", "SIGN_00290", "SIGN_00099", "SIGN_00282", "SIGN_00071", "SIGN_00047"]},

    # 8. Unsupported / Negative Tests (Must Fail Closed)
    {"input": "Quantum astrophysics calculations are complicated", "expected_supported": False, "contains_signs": []},
    {"input": "Let us invest in blockchain cryptocurrency tokens", "expected_supported": False, "contains_signs": []},
    {"input": "The Renaissance architecture of Florence is magnificent", "expected_supported": False, "contains_signs": []}
]

@pytest.mark.parametrize("tc", GOLDEN_TEST_CASES)
def test_golden_sentence_pipeline(tc):
    sem = semantic_extractor._extract_rule_based(tc["input"], allow_unknown=False)
    
    if not tc["expected_supported"]:
        assert sem.status == "unsupported", f"Expected unsupported for: {tc['input']}"
        return

    assert sem.status == "supported", f"Failed semantic extraction for: {tc['input']}"
    
    seq = isl_realization_engine.realize(sem)
    assert len(seq) > 0, f"No sequence generated for: {tc['input']}"
    
    is_valid, err = validator.validate_sequence(seq)
    assert is_valid, f"Validation failed for '{tc['input']}': {err}"

    sign_ids = [s.sign_id for s in seq]
    for req_sign in tc["contains_signs"]:
        assert req_sign in sign_ids, f"Missing required sign {req_sign} in output {sign_ids} for input: {tc['input']}"

if __name__ == "__main__":
    pytest.main(["-v", __file__])
