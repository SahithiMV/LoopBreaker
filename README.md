# LoopBreaker

Detect repeated fix loops and highlight **recent edits** most likely causing breaks.  
Works with **Diagnostics**, **VS Code Tests**, and **Tasks** (e.g., `pytest`, `jest`).

## Features
- Watches your saved edits and fingerprints code blocks.
- Auto-highlights suspect regions when:
  - **Diagnostics** report errors,
  - **Tests** fail (Testing API),
  - **Tasks** fail (pytest/jest/etc).
- Panel shows recent edits and current suspects.
- Press **Esc** to clear highlights.

## Commands
- **LoopBreaker: Open Panel**
- **LoopBreaker: Analyze All Breaks**
- **LoopBreaker: Clear Highlights** (also bound to **Esc**)
- **LoopBreaker: Status Menu** (quick actions)

## Settings
- `loopbreaker.maxWindowSeconds` (default 900)
- `loopbreaker.minRepeats` (default 3)
- `loopbreaker.normalizeWhitespace` (default true)
- `loopbreaker.highlightPadLines` (default 3)

## Tips
- Install the language extension in your **Extension Development Host** (e.g., Python, Pylance) so diagnostics appear there.
- Use VS Code **Test Explorer** or **Tasks** to surface logical failures (no terminal sniffing required).

## Privacy
LoopBreaker does not send code, telemetry, or edit history anywhere.
