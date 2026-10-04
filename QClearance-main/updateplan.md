# MASTER AI-ASSISTED CODING SPECIFICATION

## Project Title

**Airport Runway Sequencing Under Uncertainty: An Intelligent Decision-Support and Optimization Framework**

### Alternative academic title

**Intelligent Airport Runway Sequencing Under Uncertainty Using Fuzzy Prioritization, TOPSIS, Genetic Algorithms, and QUBO Optimization**

---

# 1. PROJECT PURPOSE

Build a complete academic software prototype for **airport runway sequencing under uncertain operating conditions**.

The system should generate synthetic aircraft/runway scenarios, evaluate aircraft priorities using fuzzy logic, rank aircraft using TOPSIS, generate baseline runway sequences using FCFS and Greedy approaches, optimize the sequence using Genetic Algorithm and QUBO, allow a human/instructor to review and modify the proposed sequence, and finally compare all methods using quantitative evaluation metrics.

The system is a **research/academic simulation and decision-support prototype**.

It is **not intended for real-world air-traffic control or operational runway control**.

All aircraft, timings, weather conditions, priorities, and numerical values used in the prototype are synthetic unless explicitly imported as a research dataset.

---

# 2. CORE RESEARCH PROBLEM

Airport runway sequencing is a combinatorial scheduling problem.

Given:

* multiple aircraft,
* one or more runways,
* estimated arrival times,
* uncertainty in arrival times,
* aircraft priority,
* weather conditions,
* fuel/time criticality,
* runway availability,
* runway occupancy time,
* separation requirements,

the system must determine an appropriate landing sequence.

The project studies how different prioritization and optimization approaches behave under uncertain scenarios.

The research pipeline is:

```text
Synthetic / Configurable Airport Scenarios
                ↓
        Uncertainty Modeling
                ↓
      Fuzzy Priority Assessment
                ↓
         TOPSIS Ranking
                ↓
       Baseline Sequencing
         /            \
       FCFS          Greedy
         \            /
          ↓          ↓
       Optimization Layer
         /          \
        GA          QUBO
         \          /
          ↓
      Recommended Sequence
                ↓
      Human Review / Override
                ↓
       Final Accepted Sequence
                ↓
      Multi-Metric Evaluation
                ↓
          Experiments
                ↓
       Results & Analysis
```

---

# 3. ENTIRE PROJECT MODULE STRUCTURE

The system contains exactly 7 logical modules.

## Module 1 — Scenario Generation and Uncertainty Modeling

Generates synthetic aircraft/runway scenarios and uncertain operational conditions.

## Module 2 — Fuzzy Prioritization

Converts uncertain/linguistic operating factors into a numerical priority score.

## Module 3 — TOPSIS Ranking

Ranks aircraft using multi-criteria decision-making.

## Module 4 — Baseline Sequencing

Implements:

* FCFS
* Greedy priority-based sequencing

## Module 5 — Optimization

Implements:

* Genetic Algorithm
* QUBO formulation and solver

## Module 6 — Human-in-the-Loop

Allows an instructor/user to inspect, modify, accept, or reject the recommended sequence.

## Module 7 — Evaluation and Experimental Analysis

Compares all methods using quantitative metrics and produces tables/graphs.

---

# 4. DEVELOPMENT PRINCIPLE

The system must be built incrementally.

Do not implement the whole project as one giant file.

Each module must:

1. Have its own service/class/function.
2. Have its own tests.
3. Have documented inputs and outputs.
4. Be callable independently.
5. Be integrated only after unit tests pass.

Priority order:

```text
Correct data model
        ↓
Correct algorithm
        ↓
Unit testing
        ↓
Module integration
        ↓
API
        ↓
Frontend
        ↓
Visualization
        ↓
Experimentation
        ↓
Report generation
```

Do not create fake/static algorithm results just to make the UI look complete.

---

# 5. RECOMMENDED TECHNOLOGY STACK

## Frontend

Use:

* React
* TypeScript
* Vite
* Tailwind CSS
* Recharts
* React Router
* Axios or fetch

Optional:

* Framer Motion for controlled UI animation

## Backend

Use:

* Python
* FastAPI
* Pydantic
* NumPy
* Pandas

## Algorithms

Fuzzy:

* scikit-fuzzy OR a transparent custom implementation

TOPSIS:

* custom NumPy implementation

FCFS:

* custom implementation

Greedy:

* custom implementation

GA:

* custom implementation OR DEAP

QUBO:

* dimod / PyQUBO / compatible QUBO tooling

Classical solver:

* simulated annealing
* exact solver for very small instances
* another compatible QUBO solver where available

Use the solver that is supported reliably in the actual development environment.

Do not make the project depend on quantum hardware.

## Database

Use:

* SQLite for structured persistence

For the first prototype, JSON/CSV seed data can also be used.

---

# 6. REPOSITORY STRUCTURE

Use a structure similar to:

```text
airport-runway-sequencing/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── types/
│   │   ├── charts/
│   │   └── utils/
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   │
│   │   ├── api/
│   │   │   ├── scenarios.py
│   │   │   ├── fuzzy.py
│   │   │   ├── topsis.py
│   │   │   ├── sequencing.py
│   │   │   ├── optimization.py
│   │   │   ├── human_review.py
│   │   │   └── evaluation.py
│   │   │
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   │
│   │   ├── algorithms/
│   │   │   ├── scenario_generator.py
│   │   │   ├── uncertainty.py
│   │   │   ├── fuzzy_priority.py
│   │   │   ├── topsis.py
│   │   │   ├── fcfs.py
│   │   │   ├── greedy.py
│   │   │   ├── genetic_algorithm.py
│   │   │   ├── qubo.py
│   │   │   └── evaluation.py
│   │   │
│   │   ├── config/
│   │   │   ├── fuzzy_rules.json
│   │   │   ├── criteria.json
│   │   │   └── settings.json
│   │   │
│   │   └── utils/
│   │
│   └── tests/
│
├── data/
│   ├── seed/
│   ├── generated/
│   └── experiments/
│
├── docs/
│   ├── architecture.md
│   ├── methodology.md
│   ├── api.md
│   └── experiments.md
│
├── notebooks/
│   └── experiments/
│
├── README.md
└── docker-compose.yml
```

---

# 7. COMMON DATA MODEL

The same aircraft object must flow through all modules.

Use a common structure.

```json
{
  "aircraft_id": "A01",
  "flight_number": "SIM001",
  "aircraft_type": "Medium",
  "arrival_estimate": 12.5,
  "arrival_lower": 11.8,
  "arrival_upper": 13.4,
  "fuel_remaining": 42,
  "fuel_criticality": 8,
  "passenger_priority": 5,
  "emergency_level": 2,
  "weather_condition": "Moderate",
  "weather_severity": 5,
  "runway_occupancy_time": 3.2,
  "required_separation": 2.5,
  "training_value": 6,
  "risk": 7,
  "complexity": 6
}
```

Use synthetic values.

Do not claim that these values correspond to actual operational thresholds.

---

# 8. SYSTEM CONFIGURATION

All research-sensitive settings must be configurable.

Do not hard-code values throughout the source code.

Create:

```text
settings.json
criteria.json
fuzzy_rules.json
```

Store:

* criterion weights
* benefit/cost direction
* uncertainty parameters
* membership function breakpoints
* fuzzy rules
* GA population size
* GA generations
* mutation rate
* crossover rate
* QUBO penalty coefficients
* simulation seed

---

# 9. MODULE 1 — SCENARIO GENERATION AND UNCERTAINTY

## 9.1 Objective

Generate realistic-looking but explicitly synthetic runway-sequencing scenarios.

The module must support:

* aircraft generation
* arrival-time uncertainty
* weather uncertainty
* emergency levels
* fuel/time criticality
* runway availability
* separation constraints
* scenario labels

---

# 10. SCENARIO DEFINITIONS

Create at least six base scenarios:

```text
S1
S2
S3
S4
S5
S6
```

Suggested conceptual scenarios:

### S1 — Normal Operations

Low uncertainty.

### S2 — Weather Degradation

Reduced visibility / adverse weather represented through a configurable severity variable.

### S3 — High Traffic

Higher aircraft density and tighter scheduling conditions.

### S4 — Fuel-Critical Aircraft

One or more aircraft have increased urgency.

### S5 — Mixed Emergency Scenario

Multiple priority factors are active simultaneously.

### S6 — High-Uncertainty Scenario

Multiple uncertain parameters vary within configured ranges.

These are scenario labels, not real aviation operating procedures.

---

# 11. UNCERTAINTY MODEL

The main research theme is **uncertainty**.

At minimum model:

### Arrival-time uncertainty

Instead of:

```text
ETA = 12.0
```

store:

```text
ETA nominal = 12.0
ETA lower = 11.4
ETA upper = 12.8
```

Represent the uncertainty interval.

Optionally model a probability distribution.

---

# 12. UNCERTAINTY PARAMETERS

Create configurable uncertainty levels:

```text
LOW
MEDIUM
HIGH
```

Example conceptual mapping:

```text
LOW:
small ETA variation

MEDIUM:
moderate ETA variation

HIGH:
large ETA variation
```

Do not hard-code these values as real-world aviation standards.

Document them as simulation parameters.

---

# 13. RUNWAY MODEL

Create a runway entity:

```json
{
  "runway_id": "R1",
  "available_from": 0,
  "available_until": 60,
  "status": "AVAILABLE"
}
```

Support one runway initially.

Architect the code so multiple runways can be added later.

---

# 14. AIRCRAFT ATTRIBUTES

Each aircraft should contain:

* aircraft ID
* flight ID
* aircraft type
* ETA
* ETA uncertainty
* fuel criticality
* emergency level
* weather sensitivity
* passenger priority
* runway occupancy time
* separation requirement
* complexity
* risk
* training value

Not every attribute must be used by every algorithm.

---

# 15. MODULE 1 INPUTS

Inputs:

* number of aircraft
* scenario type
* uncertainty level
* runway availability
* random seed

Optional:

* manually supplied aircraft list

---

# 16. MODULE 1 OUTPUTS

Output:

```text
Scenario
    ↓
Aircraft list
    ↓
Uncertain arrival information
    ↓
Operational parameters
    ↓
Constraints
```

Save generated scenarios.

---

# 17. MODULE 1 UI

Create:

### Scenario Generator Page

Controls:

* scenario type
* number of aircraft
* uncertainty level
* random seed
* Generate button
* Reset button

Display:

* scenario summary
* aircraft table
* ETA interval
* risk
* complexity
* urgency
* runway information

Allow:

* JSON export
* CSV export

---

# 18. MODULE 1 VALIDATION

Test that:

* IDs are unique.
* ETA lower <= nominal <= upper.
* uncertainty is non-negative.
* risk is in allowed range.
* complexity is in allowed range.
* runway occupancy is positive.
* separation requirement is positive.
* number of generated aircraft matches requested value.

---

# 19. MODULE 2 — FUZZY PRIORITIZATION

## 19.1 Objective

Convert uncertain operational attributes into an interpretable priority score.

Default fuzzy inputs:

* Risk
* Fuel/Time Criticality
* Emergency Level
* Complexity
* Weather Severity

Output:

* Fuzzy Priority Score
* Linguistic Priority Class

---

# 20. FUZZY LINGUISTIC VALUES

Use:

```text
Low
Medium
High
Very High
```

For emergency level, optionally:

```text
Normal
Elevated
Critical
```

Keep this configurable.

---

# 21. MEMBERSHIP FUNCTIONS

Use triangular or trapezoidal functions.

For example:

```text
0 -------- 3 -------- 5 -------- 7 -------- 10
|          |          |          |          |
Low      Medium       High     Very High
```

The exact breakpoints must be stored in configuration.

---

# 22. FUZZIFICATION

For every aircraft calculate:

```text
Risk:
Low = ?
Medium = ?
High = ?
Very High = ?

Fuel Criticality:
Low = ?
Medium = ?
High = ?
Very High = ?

Complexity:
Low = ?
Medium = ?
High = ?
Very High = ?
```

Store all membership values.

---

# 23. FUZZY RULE BASE

Start with approximately 10–15 rules.

Examples:

```text
IF Emergency is CRITICAL
THEN Priority is VERY HIGH
```

```text
IF Risk is HIGH
AND Fuel Criticality is HIGH
THEN Priority is VERY HIGH
```

```text
IF Risk is HIGH
AND Complexity is HIGH
THEN Priority is VERY HIGH
```

```text
IF Weather Severity is HIGH
AND Risk is HIGH
THEN Priority is VERY HIGH
```

```text
IF Risk is MEDIUM
AND Fuel Criticality is MEDIUM
AND Complexity is HIGH
THEN Priority is HIGH
```

```text
IF Risk is LOW
AND Fuel Criticality is LOW
AND Complexity is LOW
THEN Priority is LOW
```

The final project should expose the rules in a configuration file.

---

# 24. FUZZY INFERENCE PIPELINE

```text
Crisp Inputs
    ↓
Membership Calculation
    ↓
Rule Evaluation
    ↓
Rule Strength
    ↓
Rule Aggregation
    ↓
Defuzzification
    ↓
Priority Score
```

Use Mamdani inference.

Use centroid defuzzification.

---

# 25. MODULE 2 OUTPUT FORMAT

Example:

```json
{
  "aircraft_id": "A03",
  "memberships": {
    "risk": {
      "low": 0.0,
      "medium": 0.2,
      "high": 0.8,
      "very_high": 0.0
    },
    "fuel_criticality": {
      "low": 0.0,
      "medium": 0.0,
      "high": 0.5,
      "very_high": 0.5
    }
  },
  "activated_rules": [
    {
      "rule_id": "R04",
      "strength": 0.8
    }
  ],
  "priority_score": 8.54,
  "priority_label": "Very High"
}
```

---

# 26. MODULE 2 UI

Create:

### Fuzzy Analysis Page

Display:

* aircraft
* numerical criteria
* membership chart
* linguistic categories
* activated rules
* fuzzy output graph
* final score
* priority label

Add an "Explain Calculation" panel.

Example:

```text
Risk = 8.0
→ High membership = 0.75

Fuel criticality = 9.0
→ Very High membership = 0.80

Rule R04 activated
→ strength = 0.75

Defuzzified priority
→ 8.54
```

Do not show made-up values; all values must come from the engine.

---

# 27. MODULE 3 — TOPSIS

## 27.1 Objective

Rank aircraft using multiple criteria.

Default criteria:

1. Risk
2. Fuel/Time Criticality
3. Emergency Level
4. Complexity
5. Weather Severity
6. Training/Scenario Value

The exact final research criteria must be configurable.

---

# 28. IMPORTANT TOPSIS RULE

Do not automatically include the fuzzy priority score as another criterion if the underlying fuzzy inputs are already present.

Otherwise the same information could be counted twice.

Display fuzzy priority separately.

---

# 29. TOPSIS WEIGHTS

Store default weights in configuration.

Example:

```text
Risk                    = 0.20
Fuel Criticality        = 0.25
Emergency Level         = 0.20
Complexity              = 0.10
Weather Severity        = 0.10
Training Value          = 0.15
```

The sum must equal 1.00.

These are **initial research defaults**, not scientifically established operational weights.

Provide a UI for modifying them.

---

# 30. TOPSIS CRITERION TYPES

Each criterion must support:

```text
BENEFIT
COST
```

Example:

Benefit:

Higher value → closer to ideal

Cost:

Lower value → closer to ideal

Store criterion type in configuration.

---

# 31. TOPSIS ALGORITHM

Implement:

### Step 1

Construct decision matrix.

### Step 2

Normalize using vector normalization.

### Step 3

Apply weights.

### Step 4

Find positive ideal solution.

### Step 5

Find negative ideal solution.

### Step 6

Calculate positive distance.

### Step 7

Calculate negative distance.

### Step 8

Calculate closeness coefficient.

### Step 9

Sort descending by score.

---

# 32. TOPSIS FORMULAS

For criterion j and aircraft i:

### Normalization

```text
r_ij = x_ij / sqrt(sum(x_ij²))
```

### Weighted normalized matrix

```text
v_ij = w_j × r_ij
```

### Positive ideal

For benefit criteria:

```text
A+ = max(v_ij)
```

For cost criteria:

```text
A+ = min(v_ij)
```

### Negative ideal

For benefit criteria:

```text
A- = min(v_ij)
```

For cost criteria:

```text
A- = max(v_ij)
```

### Distances

```text
S_i+ = sqrt(sum((v_ij - A_j+)²))

S_i- = sqrt(sum((v_ij - A_j-)²))
```

### Closeness coefficient

```text
C_i = S_i- / (S_i+ + S_i-)
```

Rank by descending C_i.

---

# 33. MODULE 3 OUTPUT

For every aircraft:

```text
Aircraft ID
Normalized criteria
Weighted criteria
Positive distance
Negative distance
TOPSIS score
Rank
```

---

# 34. MODULE 3 UI

Create:

### TOPSIS Page

Sections:

1. Criteria configuration
2. Criterion weights
3. Decision matrix
4. Normalized matrix
5. Weighted matrix
6. Positive ideal
7. Negative ideal
8. Separation distances
9. Final score
10. Ranking table

Add:

* ranking bar chart
* score comparison
* weight sensitivity controls

---

# 35. MODULE 4 — FCFS AND GREEDY BASELINE SEQUENCING

## Objective

Create simple baseline algorithms against which optimized methods can be compared.

---

# 36. FCFS

First-Come, First-Served.

Sort aircraft according to arrival order.

Conceptually:

```text
earliest ETA
     ↓
next ETA
     ↓
next ETA
     ↓
...
```

The actual sequence should also verify runway constraints.

---

# 37. GREEDY

Greedy selects the currently highest-priority feasible aircraft.

At every decision point:

```text
Available aircraft
       ↓
calculate current priority
       ↓
check constraints
       ↓
select highest feasible priority
       ↓
schedule aircraft
       ↓
repeat
```

Do not ignore separation constraints.

---

# 38. MODULE 4 OUTPUT

Return:

```json
{
  "method": "GREEDY",
  "sequence": ["A03", "A01", "A05", "A02"],
  "total_delay": 12.4,
  "weighted_delay": 18.7,
  "constraint_violations": 0
}
```

The exact values must be computed.

---

# 39. MODULE 5 — GENETIC ALGORITHM

## Objective

Optimize aircraft sequencing as a permutation problem.

---

# 40. GA REPRESENTATION

A chromosome is an aircraft sequence.

Example:

```text
[A03, A01, A05, A02, A04]
```

Every aircraft must appear exactly once.

---

# 41. INITIAL POPULATION

Generate multiple candidate permutations.

Sources:

* random permutations
* FCFS solution
* Greedy solution
* TOPSIS-guided solution

This gives the GA useful starting points.

---

# 42. FITNESS FUNCTION

Design a research-configurable objective.

Example:

```text
Fitness =
- α × total_delay
- β × weighted_delay
- γ × priority_violation
- δ × constraint_violation
- ε × schedule_instability
```

Because GA often maximizes fitness, alternatively define:

```text
Fitness =
Base Reward
- Penalty Terms
```

All coefficients must be configurable.

---

# 43. REQUIRED CONSTRAINTS

At minimum verify:

* every aircraft occurs once
* no aircraft is duplicated
* no aircraft is missing
* minimum separation is respected
* runway availability is respected

Optional later:

* wake-vortex category constraints
* runway compatibility
* dynamic runway closures

---

# 44. GA OPERATORS

Implement:

* selection
* crossover
* mutation
* elitism
* termination

For permutation chromosomes use operators appropriate for permutations.

Example:

* Order Crossover
* Swap Mutation

---

# 45. GA PARAMETERS

Make configurable:

```text
population_size
generations
crossover_rate
mutation_rate
elitism_count
random_seed
```

Store experiment parameters with each run.

---

# 46. GA OUTPUT

Return:

* best sequence
* objective value
* fitness
* generation count
* convergence history
* runtime
* constraint violations

The UI should show a convergence graph.

---

# 47. MODULE 5 — QUBO FORMULATION

## Objective

Represent the runway sequencing problem as a Quadratic Unconstrained Binary Optimization problem.

This is a research component of the project.

---

# 48. QUBO VARIABLES

Define binary variable:

```text
x(i,p) = 1
```

if aircraft i is assigned to position p.

Otherwise:

```text
x(i,p) = 0
```

For N aircraft there are:

```text
N × N
```

binary variables for the single-runway permutation formulation.

---

# 49. QUBO OBJECTIVE

A conceptual objective:

```text
Sequencing Cost
+
Aircraft Assignment Penalty
+
Position Assignment Penalty
+
Separation Penalty
+
Priority Delay Penalty
```

---

# 50. ASSIGNMENT CONSTRAINT

Each aircraft must occupy exactly one position:

```text
Σp x(i,p) = 1
```

Convert equality constraints into quadratic penalty terms.

---

# 51. POSITION CONSTRAINT

Each position must have exactly one aircraft:

```text
Σi x(i,p) = 1
```

Convert into a quadratic penalty term.

---

# 52. SEQUENCING COST

Define the cost associated with placing aircraft i in position p.

This should account for:

* expected waiting
* delay
* priority
* time criticality

The exact objective must be clearly documented.

---

# 53. QUBO PENALTY DESIGN

Use configurable penalty coefficients:

```text
A_assignment
B_position
C_separation
D_priority
```

The values must be stored in configuration.

Do not bury them in code.

---

# 54. QUBO SOLUTION

Support:

* exact solver for tiny instances
* simulated annealing or compatible classical QUBO solver
* optional future quantum solver

For the academic prototype, classical execution is acceptable.

The project should demonstrate:

```text
Scheduling Problem
       ↓
Binary Variables
       ↓
QUBO Matrix
       ↓
QUBO Solver
       ↓
Binary Solution
       ↓
Aircraft Sequence
```

---

# 55. QUBO VALIDATION

After decoding the binary solution:

Check:

```text
Every aircraft used exactly once
Every position occupied exactly once
No impossible assignment
Separation constraints satisfied
```

If the raw solver solution is infeasible, the system must report it instead of silently presenting it as valid.

---

# 56. QUBO OUTPUT

Return:

* QUBO variable count
* QUBO matrix/model information
* solver used
* energy/objective value
* binary solution
* decoded sequence
* feasibility status
* violations
* runtime

---

# 57. MODULE 6 — HUMAN-IN-THE-LOOP

## Objective

Allow an instructor/researcher to review the algorithmic recommendation.

This module does not automatically override the algorithm.

The user decides whether to:

* accept
* reorder
* reject
* modify

---

# 58. HUMAN REVIEW INTERFACE

Display:

### Algorithm Recommendation

```text
1. A03
2. A01
3. A05
4. A02
5. A04
```

For each aircraft show:

* priority score
* TOPSIS score
* ETA
* urgency
* reason indicators

---

# 59. MANUAL OPERATIONS

Allow:

* drag-and-drop reordering
* move up
* move down
* replace position
* add note
* accept sequence
* reject sequence
* reset to algorithm output

---

# 60. HUMAN ACTION LOG

Every modification should be logged.

Example:

```json
{
  "user": "Instructor",
  "timestamp": "...",
  "action": "MOVE",
  "aircraft": "A05",
  "from_position": 4,
  "to_position": 2,
  "reason": "Manual review"
}
```

Do not invent the reason.

Allow the user to enter it.

---

# 61. HUMAN-IN-THE-LOOP OUTPUT

Store:

* algorithm sequence
* modified sequence
* modification count
* user notes
* accepted/rejected status
* final sequence

---

# 62. MODULE 7 — EVALUATION

This is the final research module.

The system must compare:

```text
FCFS
Greedy
GA
QUBO
Human-adjusted
```

TOPSIS is primarily a prioritization/ranking component and can also be used as an input policy for sequencing.

---

# 63. EVALUATION METRICS

Use measurable metrics.

## 1. Total Delay

Sum of aircraft delays.

## 2. Weighted Delay

Give higher importance to high-priority aircraft.

## 3. Average Waiting Time

Mean waiting time.

## 4. Maximum Waiting Time

Worst-case waiting.

## 5. Priority Satisfaction

Measure whether higher-priority aircraft receive earlier positions according to the defined priority model.

## 6. Constraint Violations

Count:

* separation violations
* duplicate assignments
* missing assignments
* runway conflicts

## 7. Objective Value

Algorithm-specific optimization objective.

## 8. Runtime

Execution time.

## 9. Schedule Stability

Measure how much the sequence changes after uncertainty realization or human modification.

---

# 64. UNCERTAINTY EVALUATION

This is important because the project is specifically about uncertainty.

Run the same algorithm across:

```text
Low uncertainty
Medium uncertainty
High uncertainty
```

Example:

```text
Scenario S1
     ↓
Generate uncertainty realization 1
     ↓
Generate uncertainty realization 2
     ↓
...
     ↓
Generate uncertainty realization N
```

For each method compute:

* average objective
* standard deviation
* worst-case objective
* violation rate
* average delay

This makes the research meaningfully about uncertainty rather than just ordinary sequencing.

---

# 65. MONTE CARLO EXPERIMENTS

Use configurable simulation runs.

Example:

```text
10 runs
50 runs
100 runs
```

depending on computational cost.

Store:

```text
experiment_id
scenario_id
method
seed
uncertainty_level
metrics
runtime
parameters
timestamp
```

---

# 66. SENSITIVITY ANALYSIS

Analyze how results change when varying:

* TOPSIS weights
* uncertainty magnitude
* GA parameters
* QUBO penalty coefficients
* number of aircraft

Example:

```text
Risk Weight:
0.10
0.20
0.30
0.40
```

Compare resulting rankings and sequencing results.

---

# 67. EVALUATION VISUALIZATIONS

Create:

### Chart 1

TOPSIS score by aircraft.

### Chart 2

Fuzzy priority by aircraft.

### Chart 3

Sequence comparison.

### Chart 4

Total delay by method.

### Chart 5

Weighted delay by method.

### Chart 6

Runtime by method.

### Chart 7

Constraint violations by method.

### Chart 8

Performance under uncertainty.

### Chart 9

GA convergence curve.

### Chart 10

Sensitivity-analysis graph.

---

# 68. FINAL RESULTS TABLE

Generate dynamically:

| Method         | Total Delay | Weighted Delay | Avg Waiting | Max Waiting | Violations |    Runtime |
| -------------- | ----------: | -------------: | ----------: | ----------: | ---------: | ---------: |
| FCFS           |  calculated |     calculated |  calculated |  calculated | calculated | calculated |
| Greedy         |  calculated |     calculated |  calculated |  calculated | calculated | calculated |
| GA             |  calculated |     calculated |  calculated |  calculated | calculated | calculated |
| QUBO           |  calculated |     calculated |  calculated |  calculated | calculated | calculated |
| Human-adjusted |  calculated |     calculated |  calculated |  calculated | calculated | calculated |

Never hard-code example values into this table.

---

# 69. SYSTEM-WIDE DATABASE ENTITIES

Create tables/models for:

## Scenario

```text
id
name
type
uncertainty_level
seed
created_at
```

## Aircraft

```text
id
scenario_id
flight_number
aircraft_type
eta
eta_lower
eta_upper
fuel_criticality
emergency_level
weather_severity
risk
complexity
training_value
runway_occupancy
separation_requirement
```

## FuzzyResult

```text
id
aircraft_id
priority_score
priority_label
membership_json
activated_rules_json
```

## TOPSISResult

```text
id
scenario_id
criterion_values
weights
positive_distance
negative_distance
score
rank
```

## SequenceResult

```text
id
scenario_id
method
sequence
objective_value
total_delay
weighted_delay
violations
runtime
```

## HumanReview

```text
id
sequence_result_id
original_sequence
final_sequence
modifications
notes
status
timestamp
```

## Experiment

```text
id
experiment_name
scenario_id
method
uncertainty_level
seed
parameters
metrics
timestamp
```

---

# 70. API DESIGN

Use REST APIs.

## Scenario

```text
GET    /api/scenarios
GET    /api/scenarios/{id}
POST   /api/scenarios/generate
PUT    /api/scenarios/{id}
DELETE /api/scenarios/{id}
```

## Fuzzy

```text
POST /api/fuzzy/calculate
POST /api/fuzzy/calculate-all
GET  /api/fuzzy/{scenario_id}
```

## TOPSIS

```text
POST /api/topsis/calculate
POST /api/topsis/rank
GET  /api/topsis/{scenario_id}
```

## Sequencing

```text
POST /api/sequencing/fcfs
POST /api/sequencing/greedy
```

## Optimization

```text
POST /api/optimization/ga
POST /api/optimization/qubo
```

## Human Review

```text
POST /api/human-review
GET  /api/human-review/{id}
```

## Evaluation

```text
POST /api/evaluation/run
POST /api/evaluation/monte-carlo
POST /api/evaluation/sensitivity
GET  /api/evaluation/{experiment_id}
```

---

# 71. FRONTEND APPLICATION STRUCTURE

Navigation:

```text
Dashboard
│
├── Scenario Generator
├── Aircraft Data
├── Fuzzy Prioritization
├── TOPSIS Ranking
├── Baseline Sequencing
├── Optimization
├── Human Review
└── Evaluation
```

Also include:

```text
Methodology
Settings
Experiment History
```

---

# 72. DASHBOARD DESIGN

Display:

```text
Total Aircraft
Total Scenarios
Average Priority
Average TOPSIS Score
Current Scenario
Selected Method
Current Best Sequence
```

Charts:

* priority distribution
* TOPSIS scores
* delay comparison
* method comparison

Keep the dashboard research-oriented rather than gaming-style.

---

# 73. SCENARIO PAGE

Features:

* create scenario
* generate scenario
* load saved scenario
* view aircraft
* edit aircraft
* change uncertainty
* save
* export

---

# 74. FUZZY PAGE

Features:

* select scenario
* select aircraft
* display inputs
* show membership curves
* show membership values
* show activated rules
* show output
* display score

---

# 75. TOPSIS PAGE

Features:

* criteria table
* weights
* benefit/cost selector
* decision matrix
* normalized matrix
* weighted matrix
* ideal solutions
* final scores
* rank chart

---

# 76. SEQUENCING PAGE

Show:

```text
FCFS Sequence
Greedy Sequence
TOPSIS-guided Sequence
```

For each method show:

* sequence
* total delay
* weighted delay
* violations
* runtime

---

# 77. OPTIMIZATION PAGE

Tabs:

```text
Genetic Algorithm
QUBO
```

GA tab:

* parameters
* run
* best sequence
* fitness
* convergence chart

QUBO tab:

* variable count
* penalty parameters
* solver
* run
* energy
* sequence
* feasibility

---

# 78. HUMAN REVIEW PAGE

Display:

```text
Original Algorithm Sequence
        ↓
Drag/Reorder
        ↓
Modified Sequence
        ↓
Validation
        ↓
Approve / Reject
```

Show all modifications.

---

# 79. EVALUATION PAGE

Filters:

* scenario
* method
* uncertainty
* experiment

Display:

* KPI cards
* result tables
* comparison charts
* export controls

---

# 80. METHODOLOGY PAGE

Create a visually clear explanation of:

```text
Scenario Generation
       ↓
Fuzzy Logic
       ↓
TOPSIS
       ↓
FCFS / Greedy
       ↓
GA / QUBO
       ↓
Human Review
       ↓
Evaluation
```

Explain each mathematically and conceptually.

This page is useful during project demonstrations.

---

# 81. ERROR HANDLING

Never allow silent failures.

For example:

```text
Invalid weight total
→ show validation error

Impossible sequence
→ show constraint violation

QUBO infeasible
→ mark solution infeasible

Missing scenario
→ return clear error

Backend unavailable
→ display connection message

Empty dataset
→ show empty state
```

---

# 82. LOGGING

Backend must log:

* API errors
* experiment execution
* algorithm runtime
* scenario generation seed
* parameter configuration
* failed calculations

Do not log unnecessary personal information.

---

# 83. REPRODUCIBILITY

Every experiment must store the random seed.

Example:

```text
Experiment ID: EXP-001
Scenario: S6
Uncertainty: HIGH
Seed: 20260923
GA population: 50
Generations: 100
Mutation: 0.05
```

Re-running with identical settings should reproduce deterministic results where the algorithm permits.

---

# 84. TESTING STRATEGY

Testing must happen at three levels.

## Unit Testing

Each algorithm independently.

## Integration Testing

Module-to-module data flow.

## End-to-End Testing

Full frontend:

```text
Generate
→ Fuzzy
→ TOPSIS
→ FCFS/Greedy
→ GA/QUBO
→ Human Review
→ Evaluation
```

---

# 85. TEST CASES

At minimum test:

### Data

* valid aircraft
* invalid aircraft
* missing data
* duplicate IDs

### Fuzzy

* boundary values
* midpoint values
* maximum values
* minimum values
* rule execution

### TOPSIS

* equal values
* one dominant alternative
* cost criterion
* benefit criterion
* weight validation

### FCFS

* sorted ETA
* equal ETA
* constraint checking

### Greedy

* priority ordering
* feasibility filtering

### GA

* valid chromosome
* mutation validity
* crossover validity
* no duplicate aircraft

### QUBO

* assignment constraints
* decoding
* feasibility verification

### Human Review

* valid reordering
* invalid duplicate
* rejected sequence
* accepted sequence

### Evaluation

* metric calculation
* experiment persistence
* repeated runs

---

# 86. PHASE-WISE IMPLEMENTATION ROADMAP

This is the development schedule the AI coding agent must follow.

---

# PHASE 0 — FOUNDATION

## Completion target

0–10%

## Build

* repository
* frontend
* backend
* database
* configuration
* common data models
* API skeleton
* navigation
* basic dashboard

## Deliverables

```text
Application starts
Frontend works
Backend works
Database works
API connectivity works
```

---

# PHASE 1 — MODULE 1

## Completion target

10–20%

Implement:

* scenario generation
* six scenario templates
* aircraft generation
* uncertainty
* runway model
* validation
* persistence
* export

## Demonstration

Generate:

```text
S1–S6
```

and display all aircraft.

---

# PHASE 2 — MODULE 2

## Completion target

20–30%

Implement:

* fuzzy variables
* membership functions
* fuzzy rules
* inference
* defuzzification
* priority scores
* priority labels
* explanation UI

## Demonstration

Show:

```text
Aircraft
→ membership
→ rules
→ fuzzy score
```

---

# PHASE 3 — MODULE 3

## Completion target

30–40%

Implement:

* TOPSIS matrix
* normalization
* weighting
* ideal solutions
* distances
* final score
* ranking
* sensitivity to weights

## Demonstration

Show:

```text
S1–S6 / Aircraft
→ TOPSIS
→ ranked list
```

At this point the **first three modules are genuinely functional**.

---

# PHASE 4 — MODULE 4

## Completion target

40–50%

Implement:

* FCFS
* Greedy
* feasibility validation
* delay calculation
* baseline comparison

## Demonstration

Show:

```text
FCFS Sequence
vs
Greedy Sequence
```

---

# PHASE 5 — MODULE 5A — GA

## Completion target

50–65%

Implement:

* chromosome representation
* initial population
* fitness
* selection
* crossover
* mutation
* elitism
* convergence tracking
* experiment storage

## Demonstration

Show:

```text
Initial Sequence
        ↓
GA Iterations
        ↓
Improved Sequence
```

---

# PHASE 6 — MODULE 5B — QUBO

## Completion target

65–75%

Implement:

* binary variables
* objective
* assignment penalties
* position penalties
* separation penalty
* QUBO model
* solver
* decoding
* feasibility verification

## Demonstration

Show:

```text
Scheduling Problem
       ↓
QUBO Model
       ↓
Solver
       ↓
Sequence
```

---

# PHASE 7 — MODULE 6

## Completion target

75–85%

Implement:

* algorithm recommendation
* human review
* drag-and-drop
* sequence modification
* notes
* approval
* rejection
* audit trail

## Demonstration

```text
Algorithm Output
       ↓
Human Modification
       ↓
Final Sequence
```

---

# PHASE 8 — MODULE 7

## Completion target

85–95%

Implement:

* evaluation metrics
* Monte Carlo experiments
* uncertainty experiments
* sensitivity analysis
* comparative charts
* result tables
* experiment storage
* CSV/JSON export

---

# PHASE 9 — FINALIZATION

## Completion target

95–100%

Complete:

* UI polish
* bug fixing
* unit tests
* integration tests
* documentation
* methodology
* screenshots
* result tables
* experiment evidence
* README
* deployment

---

# 87. PROJECT COMPLETION RULE

Do not calculate completion merely by counting modules.

A module is considered complete only when:

```text
Implementation
+
Testing
+
Integration
+
UI
+
Documentation
```

are all present to a reasonable degree.

For example:

```text
Module 1 = 100%
Module 2 = 100%
Module 3 = 100%
```

means their functionality works, is tested, connected, and documented.

---

# 88. PHASE-I / 25% STATUS

For the first formal college review, aim to have:

### Completed

* Module 1
* Module 2

### Substantially implemented

* Module 3

### Prepared

* architecture for Modules 4–7
* evaluation metrics
* experiment framework

Do not claim GA, QUBO, or human-in-the-loop functionality before implementing them.

---

# 89. PHASE-II STATUS

Target:

* TOPSIS fully integrated
* FCFS
* Greedy
* GA
* QUBO

---

# 90. PHASE-III STATUS

Target:

* Human-in-the-loop
* Monte Carlo uncertainty experiments
* sensitivity analysis
* complete evaluation

---

# 91. FINAL SYSTEM WORKFLOW

The complete final application should execute:

```text
USER
 ↓
SELECT SCENARIO
 ↓
GENERATE AIRCRAFT
 ↓
GENERATE UNCERTAINTY
 ↓
VALIDATE DATA
 ↓
FUZZY PRIORITIZATION
 ↓
TOPSIS RANKING
 ↓
BASELINE SEQUENCING
 ├── FCFS
 └── GREEDY
 ↓
OPTIMIZATION
 ├── GA
 └── QUBO
 ↓
ALGORITHM RECOMMENDATION
 ↓
HUMAN REVIEW
 ↓
FINAL SEQUENCE
 ↓
UNCERTAINTY SIMULATION
 ↓
EVALUATION
 ↓
COMPARISON
 ↓
RESULTS
```

---

# 92. FINAL PROJECT OUTPUTS

The completed system must produce:

## A. Scenario Results

* aircraft parameters
* uncertainty ranges
* scenario type

## B. Fuzzy Results

* membership degrees
* activated rules
* priority scores
* labels

## C. TOPSIS Results

* normalized matrix
* weighted matrix
* ideals
* scores
* ranking

## D. Sequencing Results

* FCFS sequence
* Greedy sequence

## E. Optimization Results

* GA sequence
* QUBO sequence

## F. Human Review

* original sequence
* modified sequence
* final decision

## G. Evaluation

* delay
* waiting
* weighted delay
* violations
* runtime
* objective value
* uncertainty performance

---

# 93. EXPERIMENT MANAGEMENT

Every experiment should create a record.

Example:

```json
{
  "experiment_id": "EXP-001",
  "scenario": "S5",
  "aircraft_count": 10,
  "uncertainty": "HIGH",
  "seed": 20260923,
  "methods": [
    "FCFS",
    "GREEDY",
    "GA",
    "QUBO"
  ],
  "parameters": {},
  "results": {}
}
```

---

# 94. EXPERIMENT MATRIX

At minimum investigate combinations such as:

```text
Scenario:
S1–S6

Aircraft Count:
5
10
15

Uncertainty:
Low
Medium
High

Methods:
FCFS
Greedy
GA
QUBO
```

For each run record the defined metrics.

---

# 95. RESEARCH QUESTIONS SUPPORTED BY THE SOFTWARE

The implementation should support investigation of questions such as:

### RQ1

How does uncertainty affect runway sequencing performance?

### RQ2

How does fuzzy prioritization affect aircraft ordering?

### RQ3

How does TOPSIS ranking differ from simple arrival-order sequencing?

### RQ4

How do GA and QUBO behave compared with baseline approaches?

### RQ5

How does human review change algorithmic recommendations?

### RQ6

How sensitive are results to criterion weights and uncertainty levels?

The coding agent should not claim these questions are answered until experiments are actually run.

---

# 96. PROJECT REPORT STRUCTURE

The software should generate evidence useful for the final academic report.

Recommended report:

## Chapter 1 — Introduction

* background
* problem
* motivation
* objectives
* scope

## Chapter 2 — Literature Survey

* runway sequencing
* uncertainty
* fuzzy logic
* MCDM
* TOPSIS
* GA
* QUBO
* human-in-the-loop optimization

## Chapter 3 — System Analysis

* existing problem
* proposed framework
* requirements
* architecture
* assumptions

## Chapter 4 — Methodology

* scenario generation
* uncertainty model
* fuzzy model
* TOPSIS
* FCFS
* Greedy
* GA
* QUBO
* human review
* evaluation

## Chapter 5 — Implementation

* frontend
* backend
* database
* APIs
* algorithms
* modules

## Chapter 6 — Experimental Setup

* datasets
* synthetic scenarios
* parameters
* uncertainty levels
* seeds
* metrics

## Chapter 7 — Results and Analysis

* scenario results
* fuzzy results
* TOPSIS rankings
* sequencing results
* GA results
* QUBO results
* uncertainty analysis
* sensitivity analysis

## Chapter 8 — Conclusion and Future Work

---

# 97. REQUIRED SCREENSHOTS FOR FINAL REPORT

Capture:

1. Home dashboard
2. Scenario generation
3. S1–S6
4. Aircraft data
5. Uncertainty configuration
6. Fuzzy membership functions
7. Fuzzy rules
8. Fuzzy output
9. TOPSIS matrix
10. TOPSIS ranking
11. FCFS output
12. Greedy output
13. GA parameters
14. GA convergence
15. QUBO model
16. QUBO result
17. Human review
18. Final sequence
19. Evaluation dashboard
20. Experiment comparison

---

# 98. AI CODING AGENT RULES

The AI coding agent must follow these rules.

## Rule 1

Do not build future modules before the requested phase.

## Rule 2

Never hard-code algorithm outputs.

## Rule 3

Keep all configurable values in configuration files.

## Rule 4

Use real mathematical calculations.

## Rule 5

Separate business logic from UI.

## Rule 6

Write tests for every algorithm.

## Rule 7

Preserve reproducibility using seeds.

## Rule 8

Never silently repair invalid optimization outputs.

## Rule 9

Never call synthetic assumptions "real aviation standards."

## Rule 10

Clearly label synthetic/demo data.

## Rule 11

Do not claim experimental superiority without running experiments.

## Rule 12

Do not state that a solution is operationally safe or suitable for real-world ATC.

---

# 99. AI CODING AGENT DEVELOPMENT WORKFLOW

The AI agent must work in this order:

```text
READ THIS SPECIFICATION
        ↓
CREATE REPOSITORY
        ↓
CREATE DATA MODELS
        ↓
CREATE BACKEND SKELETON
        ↓
CREATE FRONTEND SKELETON
        ↓
IMPLEMENT MODULE 1
        ↓
TEST MODULE 1
        ↓
IMPLEMENT MODULE 2
        ↓
TEST MODULE 2
        ↓
IMPLEMENT MODULE 3
        ↓
TEST MODULE 3
        ↓
INTEGRATE 1–3
        ↓
IMPLEMENT MODULE 4
        ↓
TEST MODULE 4
        ↓
IMPLEMENT GA
        ↓
TEST GA
        ↓
IMPLEMENT QUBO
        ↓
TEST QUBO
        ↓
IMPLEMENT HUMAN REVIEW
        ↓
IMPLEMENT EVALUATION
        ↓
END-TO-END TESTING
        ↓
EXPERIMENTS
        ↓
DOCUMENTATION
```

At every phase, the AI must report:

```text
Implemented
Not Implemented
Tests Passed
Tests Failed
Known Limitations
Next Phase
```

---

# 100. ACCEPTANCE CRITERIA FOR THE COMPLETE PROJECT

The project is complete only when:

### Module 1

* scenario generation works
* uncertainty generation works
* scenario persistence works

### Module 2

* fuzzy inference works
* membership functions work
* explainability works

### Module 3

* TOPSIS works mathematically
* rankings are reproducible
* weights are configurable

### Module 4

* FCFS works
* Greedy works
* constraints are checked

### Module 5

* GA works
* QUBO formulation works
* QUBO solution is decoded and validated

### Module 6

* human modification works
* changes are logged
* final sequence is persisted

### Module 7

* metrics work
* experiments work
* uncertainty analysis works
* sensitivity analysis works
* charts work
* exports work

---

# 101. FINAL DEMONSTRATION SCENARIO

The final project demo should follow this sequence:

```text
1. Open dashboard

2. Select S5 or another project scenario

3. Generate aircraft

4. Show uncertain ETA and operational parameters

5. Run fuzzy prioritization

6. Open one aircraft

7. Show membership values and activated rules

8. Show fuzzy priority

9. Run TOPSIS

10. Show final ranking

11. Run FCFS

12. Run Greedy

13. Run GA

14. Run QUBO

15. Compare sequences

16. Open Human Review

17. Modify recommended order

18. Approve final sequence

19. Run evaluation

20. Show uncertainty experiment

21. Show comparison charts

22. Export results
```

---

# 102. FINAL VIBE-CODING COMMAND TO THE AI AGENT

Use the following instruction after providing this entire specification:

> **Implement this project phase-by-phase. Do not attempt to generate the entire application as one unverified code dump. Begin with Phase 0 and then implement Module 1. After Module 1 is working and tested, continue to Module 2, then Module 3, and so on. At every phase preserve the existing functionality. Never replace working logic with mocks. Use synthetic data and clearly label assumptions. Every algorithm must produce actual computed outputs. Maintain a clean separation between frontend, backend, algorithms, configuration, persistence, testing, and experiment management.**
>
> **Before adding a new module, inspect the existing architecture and reuse the common data models and services. After implementing each module, create or update unit tests and integration tests.**
>
> **Do not implement Modules 4–7 while I am explicitly working on Modules 1–3. When I say "continue to next phase", continue from the current repository state rather than rebuilding the project.**
>
> **For each phase, provide:**
>
> ```text
> Phase
> Completion %
> Implemented Components
> Files Added
> Files Modified
> API Endpoints Added
> Database Changes
> Tests Added
> Tests Passed
> Known Issues
> Remaining Work
> ```
>
> **Do not fabricate numerical experiment results. Any values shown in the UI must be generated by the implemented algorithms or explicitly marked as sample data.**
>
> **The final system must remain an academic simulation and decision-support prototype, not a real-world aviation control system.**

---

# 103. FINAL PHASE MAP

```text
                    PROJECT
                       │
        ┌──────────────┴──────────────┐
        │                             │
     PHASE 0                       PHASE 1
    Foundation                  Scenario Engine
        │                             │
        └──────────────┬──────────────┘
                       ↓
                  PHASE 2
             Fuzzy Prioritization
                       ↓
                  PHASE 3
                TOPSIS Ranking
                       ↓
             ======= 40% =======
                       ↓
                  PHASE 4
              FCFS + Greedy
                       ↓
                  PHASE 5
                    GA
                       ↓
                  PHASE 6
                   QUBO
                       ↓
             ======= 75% =======
                       ↓
                  PHASE 7
             Human-in-the-Loop
                       ↓
                  PHASE 8
                Evaluation
                       ↓
                  PHASE 9
          Experiments + Documentation
                       ↓
             ======= 100% =======
```

# 104. PROJECT END STATE

The completed system should answer, through actual computation:

```text
What scenarios exist?
        ↓
What is uncertain?
        ↓
Which aircraft are more critical?
        ↓
Why are they prioritized?
        ↓
What is their TOPSIS ranking?
        ↓
What sequence does FCFS produce?
        ↓
What sequence does Greedy produce?
        ↓
What sequence does GA produce?
        ↓
What sequence does QUBO produce?
        ↓
How does a human modify the recommendation?
        ↓
How do the methods perform under uncertainty?
```

The final project is therefore not just a collection of algorithms. It is an integrated **scenario-to-ranking-to-sequencing-to-evaluation research framework**.
