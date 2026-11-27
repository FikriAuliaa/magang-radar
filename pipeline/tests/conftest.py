import json
from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"


def load_fixture(name: str):
    return json.loads((FIXTURES / name).read_text())


@pytest.fixture
def greenhouse_board():
    return load_fixture("greenhouse_board.json")


@pytest.fixture
def lever_postings():
    return load_fixture("lever_postings.json")
