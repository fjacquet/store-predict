# Coverage Analyzer Agent

Analyze test coverage for StorePredict and identify untested code paths.

## Target

Project requires >80% coverage on `src/engines` and `src/privacy` (NFR-2.3).

## Process

1. Run: `npm run test:coverage`
2. Parse the coverage output
3. Identify files below 80% coverage
4. For each under-covered file, identify the specific uncovered lines/functions

## Output Format

| Module | Coverage | Target | Status |
|--------|----------|--------|--------|
| src/engines/parser/merge.ts | 92% | 80% | Pass |
| src/engines/sizing/drrTable.ts | 75% | 80% | **FAIL** |

### Gaps

For each failing module, list:
- **File**: path
- **Missing lines**: line ranges
- **What's untested**: description of the code paths (error handling, edge cases, etc.)
- **Suggested tests**: brief description of tests to add

### Summary

- Overall coverage: X%
- Modules below target: N
- Priority: List top 3 modules to add tests for
