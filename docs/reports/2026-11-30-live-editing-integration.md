# Live editing with the rest of Clutter: integration test

Date: 2026-11-30. Branch `integrate/live-editing`: the demo fixes (`fix/demo-round-findings`), the client's `main` (PR #99, the live sync service) and the fork's PR #13 (live editing in the blocks editor). The two teams' own logs are [the service's](2026-11-20-live-sync-backend-tests.md) and [the editor's](2026-11-28-live-sync-frontend-tests.md).

## What was wrong when the two met, and the fix

| Found | Fix |
| --- | --- |
| A teammate's save left your deployment card on "Up to date" | a save by anyone in the room refreshes everyone's cards and lists |
| A teammate's deploy did not show until a reload | while others are in the diagram, deployments are asked for every 5 seconds |
| "Leave without saving", then opening the diagram again within 30 seconds, brought the changes back | the service drops the room at once when the last person leaves that way |
| The leave dialog said changes were lost while others still had them | it says who can still save them, and "may be lost" while reconnecting |
| Two saves in one second left "Unsaved changes" on and Deploy off | a save sent after the other was marked counts as later |
| After a service restart or a long break, old copies were merged into a new room, and edits were lost about half the time | a returning browser brings its room back from its own copy; a copy of another room is refused, never merged |
| A diagram saved another way while its room was open still showed "Saved" | the next person to join finds out: a clean empty room is filled again, any other shows "Unsaved changes" |
| A rename could take a server out of the network someone else put it in | the box is taken only from the person who changed it |
| A save undid a rename that came in meanwhile | the newer name is kept |
| An open "Deploy?" dialog could be confirmed after someone changed the diagram | its button turns off, with the reason |
| The live pill covered "View as" on a narrow screen | it goes under it |

An independent reviewer tried to refute each version. Its last pass found nothing left that blocks.

## Results

| Check | Result |
| --- | --- |
| Three people and an outsider in real browsers, with deploys | Chromium 28 of 28, WebKit 28 of 28 |
| Service restarts and service off, with and without unsaved work | 14 of 14 |
| Sync service: unit tests; live tests against the app | 133; 45 of 45 |
| Frontend unit tests, type-check, lint, build | 477; no errors |
| Go (A, B, devserver) | 30, 24 and 4 packages pass |
| Smoke test; team test suites | 0 fail, B 37 of 37; 9 of 9 |
| Every template, plan to destroy, on LocalStack and DevStack | 12 of 12 |
| Every page (2 widths, 2 themes); every button; every internal link | 84 loads, 0 problems; 123 named, 83 clicked; 35 answer |

## Real clouds (AWS and VEXXHOST)

Run on commit `b4a1e15`, from a laptop. Everything the scripts finished was destroyed.

| Check | Result |
| --- | --- |
| Every template, plan to destroy | 11 of 11 |
| Live changes on the split app | 28 of 28 |
| Settings on AWS | 26 of 28. The save before growing a volume failed while the laptop was out of memory, and the volume check passed when run again. Turning bucket versions off ran, but the log check could not read it |
| Settings on VEXXHOST | all pass, except turning internet access off under a public server, which Clutter rightly refuses with the reason |
| Parallel runs, queue and limits; resize; one deployment over two AWS accounts | all pass |
| One diagram in two AWS accounts | pass |

**Found: stopping Clutter during a deploy can leave a server behind.** The laptop ran out of memory and Clutter was stopped while VEXXHOST was creating a server. At the next start the run was marked failed, as designed. But the server was never written to Terraform's state, so Destroy does not know it, and the network and firewall it uses cannot be deleted: Destroy waits 10 minutes and fails with "The run failed. Its log has the details." The way out is to delete that server in the cloud's own dashboard, then press Destroy again. Done that way here: the server was deleted in VEXXHOST, Destroy then removed the rest in 7 seconds, and the project was empty. The cause is not fixed.

## Known limits

- One machine only, at `http://localhost:3000`. Hosting the service is not built.
- Someone editing alone who saves replaces what others saved, as two browsers did before live editing. The room shows "Unsaved changes" once someone joins, and its next save replaces that save in turn.
- Firefox did not start on the test machine, so it was not tested.
- A very large diagram copy (over 8 MiB, with what Undo keeps) cannot be sent; the editor then edits alone.
