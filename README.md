# CLI Adventures

A browser game that teaches the command line, then uses it to teach how AI agents work. Chapter 1 runs on a real Linux inside the browser; the later chapters use a simulated terminal, so nothing can break. Please submit a pull request if you find a bug or have a suggestion.

## Chapters

1. **The Stolen Treasure** — navigate, read files, extract an archive, and recover a file.
2. **Your Workbench** — preserve an original, edit a copy, search text, read back changes, and pipe output.
3. **Before You Run It** — distinguish shell, model, and agent; inspect help, permissions, PATH, disk space, and processes.
4. **Wake the Agent** — vet an installation, protect the fictional key, inspect the request destination, and make a small request.
5. **Shape the Request** — read sample instructions, try a baseline, draft standing instructions, repeat the same request with the same model, and record observations.
6. **Memory Palace** — curate sources, exclude private material, test retrieval, and examine a question the sources cannot answer.
7. **Bring It Home** — inspect model sizes and disk space, select a simulated local model, and inspect its process.
8. **Standing Orders** — back up and extend earlier instructions, inspect one file and then a collection, describe that procedure as a skill, enable a tool, decline a request, then approve and compare.
9. **Ghost in the Downloads** — apply those skills to a malicious file, an injected instruction, and a persistent process.

The agent sequence adapts the [Sandbox Series workshop progression](https://github.com/CUNY-AI-Lab/sandbox-series/blob/main/WORKSHOP.md): instructions and controlled comparisons, then sources, then skills and tools. Exercise completion checks commands and saved work, not whether generated answers are accurate. The comparison exercise asks players to record evidence and note scripted fallbacks. Local-model behavior in this game is simulated, not a downloaded inference runtime.

Each adventure has two-to-four-step practice blocks. The challenge panel shows the task number, adventure number, task, and hint. Chapter details holds the skill being added and the earlier skills it reuses; on phones it starts on a separate row below Hint. The 112 tasks form 33 blocks, with inspections before changes and readbacks after them. File work carries forward: later instructions extend the learner's earlier prompt, with a backup before revision.

Version 2 and 3 saves migrate to version 4 by stable chapter and task identifiers, retaining files and progress. A player about to begin the old prompt baseline first gets the new copy-example step. Version 4 saves store those identifiers, so later task insertions do not shift a returning player to a different exercise. Each adventure can also be replayed from the sidebar.

Chapters unlock in order and can be replayed from the sidebar. Progress is saved in the browser, and on the player's CUNY account after CUNY Login (see Saved progress).

## Kale, the sprite

Kale sits beside the current task. It jumps when you complete a challenge, looks worried and explains when a command fails, gives a hint (then a bigger one) when clicked, and throws confetti when a chapter or the whole game is done. It can be switched off in the sidebar, and it stays still when the system asks for reduced motion.

When the Worker has a gateway key, Kale's lines and the in-game agent's cloud answers come from a fast language model (DeepSeek V4.1 Flash through the CUNY AI Lab gateway). Otherwise both use scripted lines. Challenges never depend on what the model says, so the game plays the same either way. The local model in Chapter 7 is simulated and never makes a network call, which matches what the game tells players.

Model-written lines carry no label. Scripted stand-ins for the agent's cloud answers say why they appeared (model not connected, busy, or no answer). Each model request is made once and never retried. Clicking Kale again while a hint is on its way does nothing; a newer line cancels an older request. After a rate limit, or three failures in a row, the game uses scripted lines for a minute or two before asking again.

## Saved progress

The browser save is the working copy; the game never waits on the network. On the arcade Worker, **CUNY Login** signs the player in on this origin (Doorway's private `WorkerIdentity` binding, PKCE, an opaque HttpOnly session cookie) and `static/cloud.js` keeps one saved item for them in the Lab's shared My work store (`cail-work-accounts`, app `cli-adventures`, kind `progress`). The Worker forwards only `GET`/`PUT /api/work/entries[/id]`, with the identity taken from the session; the store decides ownership.

- Signing in with existing browser progress uploads it. A fresh browser takes the account copy.
- If the account copy changed somewhere else and this browser also has progress, the terminal asks which to keep. Nothing is merged or overwritten unasked.
- A failed save retries after 2, 8 and 30 seconds, then stops and shows **Retry saving**. An ended sign-in says so; play and the browser save continue.
- Chapter 1 on the real Linux is not saved until the chapter is done, as before.

## How the game adapts

`static/coach.js` keeps what the game knows about a player, in plain code that the model never sees and the player's words never change. The three parts feed each other.

- **Skills.** Every command counts as evidence for the concepts it uses (moving around, reading, organizing, archives, permissions, variables, processes, searching, output, scripts), in the order the chapters teach them. A success raises a concept's estimate and a failure lowers it; a success right after a big hint counts for less. The sidebar shows them under **Your skills**.
- **The hint ladder.** Clicking Kale climbs one step at a time: the goal, then the idea, then a question, then which command, then the exact command. How high Kale may go is capped by errors on this challenge, time stuck and skill with its concept, never by what the player types. When a hint is taken up and works, the next one starts lower. When Kale's lines come from the model, it only gets the words for the allowed step, the exact command only at the top step, and any reply that names the command too early is replaced with the scripted line. Each hint is logged with whether the next command used it and whether it worked.
- **The review.** When a chapter ends, Kale takes a nap for two tasks using commands already taught. The Commands reference remains available. Reviews favour weaker skills and give recently passed, solid skills a chapter's gap. Each review gets fresh materials under `~/review/chapter-N`, with explicit paths that work from any directory; earlier answers cannot satisfy a later review. Reviews check end states, and their commands cannot advance the next adventure. Results move skills more than a single command does. `skip` continues to the next adventure.

## Real Linux

Chapter 1 plays on a real Linux by default: Linux 6.12 with bash, booted inside the tab by the [v86](https://github.com/copy/v86) emulator. Nothing runs on a server. The first visit downloads about 11 MB and takes a few seconds; after that, every command, error and output is the real thing, and challenges are checked against the real files. When Chapter 1 is done, Chapter 2 picks up in the simulator, which plays the AI agent and its tools. The mode button in the terminal title bar reads **Linux · Bash** or **Simulator**. Select it to switch. The game remembers a player who chooses the simulator. Players whose browser asks to save data, or who are already past Chapter 1, start in the simulator. How the image is built, and its licenses, are in [`vm/README.md`](vm/README.md).

## Features

- Bash-style prompt that shows the current directory beside the editable command
- A small shell: paths with `~` and `..`, hidden dotfiles, permissions, `*` globs, pipes (`|`), `>` and `>>`, `&&`, `$VARIABLES`, and scripts
- Beginner-friendly errors with a tip under each one
- Command history (↑/↓), Tab completion for commands, sub-commands and paths, and Ctrl+L to clear
- A command reference that grows with each chapter; its entries drop a command at the prompt, handy on phones
- Expand button that lets the terminal fill the screen (Esc restores it)
- One scrollback area for commands, output and the live prompt. Task help sits beside it on desktop and below it on phones.

## Accessibility

- Screen readers announce output from the terminal log. Task completion and Kale’s hints have their own status regions.
- Every control is a real button, link or disclosure with a visible focus ring; a skip link jumps to the prompt
- Tab completes names but never traps focus: on an empty prompt it moves on as usual
- Text meets WCAG AA contrast; directories are marked with a trailing `/`, not by colour alone
- Respects reduced motion (no jumping, no confetti) and Windows high-contrast (forced colours)

## Deployment

### Cloudflare Worker (Arcade)

The arcade installation is https://cli-adventures.ailab-452.workers.dev/.
Run `npm ci`, `npm run check`, then `npm run deploy`. The Worker serves the game, exposes `/health` with its source release, and answers `POST /api/llm` for Kale and the in-game agent. Games returns to the shared arcade; CUNY Login opens the existing Lab workspace.

Signed-in players use their own CAIL allowance for Kale and the agent. Guests use the lab's app key (`sk-cail-…`), from the CAIL Model Access Registry:

```sh
npx wrangler secret put CAIL_GATEWAY_API_KEY
```

Calls go through the private `GATEWAY` binding to the model in the `LLM_MODEL` var (`deepseek-v4.1-flash-1214` by default). `src/player-allowance.ts` decides who pays and is the same file in all four Arcade games. `CAIL_FALLBACK_KEY` is an optional temporary secret that pays only when the usual route is down, never when a limit is reached. `/api/llm` only accepts the game's own requests: same-origin (cross-site browser requests are refused), capped input lengths, short replies, and at most 20 requests a minute per visitor (the `LLM_LIMITER` binding). Without the key, guests get a 503 and the page uses its scripted lines. For local development, put the key in `.dev.vars`.

### Static hosting

`index.html` and `static/` also run from any static host or GitHub Pages. Without the Worker there is no `/api/llm`, so Kale and the agent use their scripted lines.

## Technologies Used

- Frontend: HTML, CSS, JavaScript. `static/engine.js` is the game (filesystem, shell, chapters), `static/sprite.js` is Kale, and `static/game.js` drives the page
- Hosting: Cloudflare Worker (`src/index.ts`, with `src/llm.ts` for the model endpoint)
- Tests: `npm test` plays every chapter through the engine, checks `/api/llm` against a fake gateway, checks sign-in and the My work proxy against fake Doorway and store bindings, and checks account saves against a fake store

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
