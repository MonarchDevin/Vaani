import pytest
from backend.app.models.schemas import SignSequenceItem
from backend.app.core.validator import validator

def test_valid_sequence():
    seq = [
        SignSequenceItem(position=0, sign_id="SIGN_00001", label="HELLO"),
        SignSequenceItem(position=1, sign_id="SIGN_00002", label="GOOD"),
        SignSequenceItem(position=2, sign_id="SIGN_00003", label="MORNING")
    ]
    is_valid, err = validator.validate_sequence(seq)
    assert is_valid
    assert err is None

def test_valid_unknown_fallback_sequence():
    seq = [
        SignSequenceItem(position=0, sign_id="SIGN_00021", label="I"),
        SignSequenceItem(position=1, sign_id="SIGN_UNKNOWN", label="UNKNOWN", original_word="pizza", is_unknown=True),
        SignSequenceItem(position=2, sign_id="SIGN_00042", label="WANT")
    ]
    is_valid, err = validator.validate_sequence(seq)
    assert is_valid
    assert err is None

def test_invalid_sign_id_format():
    with pytest.raises(Exception):
        SignSequenceItem(position=0, sign_id="INVALID_ID", label="HELLO")

def test_unknown_sign_id():
    seq = [
        SignSequenceItem(position=0, sign_id="SIGN_99999", label="UNKNOWN")
    ]
    is_valid, err = validator.validate_sequence(seq)
    assert not is_valid
    assert "does not exist in the approved" in err

def test_exceeds_max_signs_limit():
    seq = [
        SignSequenceItem(position=i, sign_id="SIGN_00001", label="HELLO")
        for i in range(26)
    ]
    is_valid, err = validator.validate_sequence(seq)
    assert not is_valid
    assert "exceeds maximum allowed" in err
