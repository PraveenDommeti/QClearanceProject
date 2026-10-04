export type LinguisticLabel = "Low" | "Medium" | "High" | "Very High";
export type EmergencyLabel = "Normal" | "Elevated" | "Critical";

export type FuzzyInputKey =
  | "risk"
  | "fuel_criticality"
  | "emergency_level"
  | "complexity"
  | "weather_severity";

export interface InputMemberships {
  [label: string]: number;
}

export interface AllInputMemberships {
  risk: InputMemberships;
  fuel_criticality: InputMemberships;
  emergency_level: InputMemberships;
  complexity: InputMemberships;
  weather_severity: InputMemberships;
}

export interface FuzzyRuleAntecedent {
  input: FuzzyInputKey;
  label: LinguisticLabel | EmergencyLabel;
}

export interface FuzzyRule {
  rule_id: string;
  id?: string;
  antecedents: FuzzyRuleAntecedent[];
  consequent: LinguisticLabel;
  description?: string;
  strength?: number;
}

export interface ActivatedRule {
  rule_id: string;
  id: string;
  strength: number;
  consequent: LinguisticLabel;
  description?: string;
}

export interface FuzzyResult {
  aircraft_id: string;
  memberships: AllInputMemberships;
  activated_rules: ActivatedRule[];
  priority_score: number;
  priority_label: LinguisticLabel;
  defuzzification_samples?: { x: number; y: number }[];
}
