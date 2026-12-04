import Mathlib

namespace LeanProofStarter

theorem and_commute (P Q : Prop) : P ∧ Q ↔ Q ∧ P := by
  constructor
  · intro h
    exact ⟨h.2, h.1⟩
  · intro h
    exact ⟨h.2, h.1⟩

theorem or_commute (P Q : Prop) : P ∨ Q ↔ Q ∨ P := by
  constructor
  · intro h
    cases h with
    | inl hp => exact Or.inr hp
    | inr hq => exact Or.inl hq
  · intro h
    cases h with
    | inl hq => exact Or.inr hq
    | inr hp => exact Or.inl hp

theorem imp_iff_not (P Q : Prop) :
    (P → Q) ↔ (¬ Q → ¬ P) := by
  classical
  constructor
  · intro hpq hnq hp
    exact hnq (hpq hp)
  · intro hcontr hp
    by_contra hnq
    exact hcontr hnq hp

theorem zero_add_by_induction (n : Nat) :
    0 + n = n := by
  induction n with
  | zero => rfl
  | succ n ih =>
    simpa [Nat.add_succ] using congrArg Nat.succ ih

end LeanProofStarter
