from apps.api.stabilizer import Stabilizer


def feed(stabilizer, label, confidence, frames):
    return [c for c in (stabilizer.push(label, confidence) for _ in range(frames)) if c]


def test_holding_one_handshape_commits_once():
    assert feed(Stabilizer(), "A", 0.95, 40) == ["A"]


def test_repeat_without_idle_gap_is_blocked():
    s = Stabilizer()
    feed(s, "A", 0.95, 40)
    assert feed(s, "A", 0.95, 40) == []


def test_doubled_letter_after_idle_gap():
    s = Stabilizer()
    feed(s, "A", 0.95, 20)
    feed(s, None, 0.0, 15)
    assert feed(s, "A", 0.95, 25) == ["A"]


def test_low_confidence_never_commits():
    assert feed(Stabilizer(), "A", 0.40, 60) == []


def test_flicker_between_two_labels_commits_nothing():
    s = Stabilizer()
    committed = [c for i in range(60) if (c := s.push("A" if i % 2 else "S", 0.95))]
    assert committed == []


def test_two_letter_sequence():
    s = Stabilizer()
    out = feed(s, "H", 0.95, 20) + feed(s, None, 0.0, 12) + feed(s, "I", 0.95, 20)
    assert out == ["H", "I"]


def test_idle_label_is_not_emitted():
    assert feed(Stabilizer(), "nothing", 0.99, 20) == []


def test_reset_clears_repeat_guard():
    s = Stabilizer()
    feed(s, "A", 0.95, 20)
    s.reset()
    assert feed(s, "A", 0.95, 25) == ["A"]
