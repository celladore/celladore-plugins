---
name: whet-review
description: Use when reviewing a code change or pull request for correctness, security, tests, and maintainability with Whet's code quality workflow.
---

# Whet code review

1. Establish the change boundary: repository, base and head, intended behavior, affected languages, and available tests. Read project guidance before reviewing.
2. Inspect the changed code and its callers. Look for behavior regressions, unsafe data handling, broken contracts, missing validation, and inadequate tests. Use available Whet quality analysis only when the user has an authorized installation and the tool is present. Record which checks actually ran.
3. Group repeated occurrences of one defect into a single finding. For each finding, give severity, affected locations, a concrete failure path, and the smallest safe correction. Separate verified defects from risks that need a test or runtime check.
4. Propose fixes as a reviewable patch or concise steps. Preview and verify the diff before applying any automatic fix. Keep unrelated changes out of the review.
5. Report the checks run, their results, remaining uncertainty, and whether the change is ready for a human decision. Do not claim Whet engine execution or a passing CI run unless its actual output was observed.

