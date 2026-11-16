Original prompt: Play Adventure 1 on the live Worker and iteratively refine every subsequent adventure into measured, modular building blocks that teach a skill, practise it, and reuse earlier skills.

## Live baseline — 2026-11-15
- Serving release at start: eac4a93.
- Played the ten Adventure 1 tasks through the browser in Linux mode. The revised last three commands worked from hidden_vault without changing directory.
- Found a transition issue: the completed Linux chapter briefly says "every Linux challenge" and "all done" before review. Reviewing the handoff and the later chapters next.
- Preserve separate evidence for actual live browser play, local browser play, engine walkthroughs, and model responses.

## Plan
- Inspect the end-of-chapter review and handoff.
- Add short learn/practise/combine groups, retrieval of earlier skills, and visible module purpose to each chapter.
- Keep identifiers stable and migrate old save positions. Ensure every chapter can be replayed independently.
- Verify all walkthroughs, misleading progress/completion cases, reviews, and browser presentation.

## Iterative refinements and checks
- Played Adventure 1 on the deployed eac4a93 Worker. Its last three commands work in hidden_vault. The review failed on the displayed relative path and introduced untaught touch/cp operations.
- Replaced those operations with familiar reading, mkdir and mv. Scoped each review to fresh chapter materials and used explicit ~/ paths. Removed the delay that exposed the next challenge before its review.
- Built 33 blocks across all nine adventures (112 tasks), each connecting a new skill to prior practice. Added inspections and readbacks, a controlled prompt comparison, source verification, and manual inspection before delegation.
- Browser play caught an early real-review race. Serial command handling now prevents overlapping review checks. Review commands cannot complete the next adventure.
- Preserved learner files between chapters; setup had been replacing the directory that held earlier instructions. Added a backup-and-extend exercise and regression checks.
- Browser play revealed repetitive mastered reviews, an outdated privacy letter, and a one-file wildcard exercise. Added spacing for recent successes, aligned the letter with the actual chapter order, and supplied two distinct file types before writing a skill.
- Local browser completed all nine adventures and their reviews. Replayed revised prompt and delegation blocks after refinements. Local cloud answers were explicitly labelled scripted fallbacks; this is not evidence of model instruction-following quality.
- Automated checks cover complete and direct chapter replay, no skipped tasks, preserved learner files, all v3 save positions, v4 ID restoration, review separation and spacing, and the prompt comparison. 97 tests passed before the final layout/docs pass.
- Narrow viewport check found no horizontal overflow. Final release/live handoff verification is recorded separately in the local release archive.
