---
name: review
description: Independently review a code change, plan or interface against its requirements, reporting only findings backed by evidence, with severity. Use when asked for a review, before acceptance or merging, and when handling review feedback. The reviewer is not the one who did the work.
---

# Independent review

**Input:** the requirement or task, and what to review (commits, diff, files or
screens).
**Output:** findings and a verdict.
**Permission:** read-only. Do not edit code while reviewing.

If you wrote this yourself, say that it is a self-check and suggest another agent,
preferably on a different model.

## Steps

1. Read the requirement and acceptance criteria **before** the author's own
   explanation.
2. Look at the whole change: `git diff <base>...<head>`, plus `git status --short`
   if something is uncommitted. Read the code that calls what changed.
3. Go through it in this order:
   - **Requirement:** what is missing, extra or misunderstood?
   - **Behavior:** edge inputs, errors, concurrency, retries.
   - **Permissions and data:** server-side checks, data exposure, migrations,
     compatibility.
   - **Tests:** would they fail without the change, or do they only repeat the
     code?
   - **Maintenance:** duplication, needless complexity.
   - **Interface, if any:** walk the full flow for each user role; empty, error and
     loading states; keyboard and small screens.
4. Try to disprove each finding: open the code, and check whether it is handled
   elsewhere. If you are not sure, write it as a question, not a defect.

## Result

```markdown
## Verdict
Pass | Pass with conditions | Fail - the reason in one sentence

## Findings
- [critical | should fix | minor] `file:line` - the problem.
  When: <input or steps> → <wrong result>. Suggested fix: <short>.

## Not checked
- <what you did not read or run, and why>
```

If there are no findings, say so; do not pad the list. Style preferences are not
defects.

## Receiving feedback

Check each comment against the real code before changing anything. If it is right,
fix it and check again; if it is wrong, answer with evidence; if it is unclear,
ask. Fix critical items first.
