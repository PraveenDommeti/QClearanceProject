"""Legacy Phase-I placeholder retained for backward-compatibility tests.

Actual aircraft-level Phase-II sequencing implementations live under
``backend/modules/runway/algorithms/``.
"""

from __future__ import annotations


def fcfs_sequence(*args, **kwargs):
    raise NotImplementedError(
        "Phase-I placeholder only. Use backend.modules.runway.algorithms.fcfs.solve() for aircraft-level sequencing."
    )


def greedy_sequence(*args, **kwargs):
    raise NotImplementedError(
        "Phase-I placeholder only. Use backend.modules.runway.algorithms.greedy.solve() for aircraft-level sequencing."
    )


def ga_sequence(*args, **kwargs):
    raise NotImplementedError(
        "Phase-I placeholder only. Use backend.modules.runway.algorithms.genetic.solve() for aircraft-level sequencing."
    )


def qubo_sequence(*args, **kwargs):
    raise NotImplementedError(
        "Phase-I placeholder only. Use backend.modules.runway.algorithms.qubo_sa.solve() for aircraft-level sequencing."
    )
