# Native desktop acceptance (not executed yet)

This deliberately does not install in an existing vault, start Obsidian, read
its configuration or modify any account. Run `npm test` and then
`node tools/prepare-native-fixture.cjs` to create a new synthetic vault under
the operating-system temporary directory. No target parameter is accepted.
Only the three exact built installation files and labeled fake notes are copied;
no plugin enablement or real vault is selected. The script outputs the fresh
path. Review it before opening in a separately authorized isolated desktop host.

For actual native acceptance, the operator must consent to opening only this
fresh directory in Obsidian (not the real personal vault), enable only this
local candidate, and record the actual Obsidian/OS/app version. No network
connection or account is needed. If Obsidian cannot isolate a disposable host
from existing user settings, defer rather than switch or alter the real vault.

1. Open Synthetic-note, use link preview, modify input and verify stale preview
   cannot apply; apply exact block and verify original text unchanged.
2. Add a second UUID, unlink one, switch to second note mid-preview, verify no
   wrong-note write. Restart only the fixture and reindex explicit note.
3. Select marked synthetic text, inspect title-only and separate frame preview,
   confirm local session drafts; verify no note path/body/attachments are added.
4. Start synthetic demo; frame, claim, handoff, acknowledge, complete, verify
   evidence, close; check sample only, simulated timeout/reconcile and conflicts.
5. Manually save a reviewed draft archive with a throwaway passphrase; ensure
   data.json contains only encrypted envelope (including no known draft text or
   password). Restart fixture, wrong passphrase fails, correct passphrase restores
   as local unverified draft only; no auto-send. Explicitly remove archive.
6. Verify keyboard navigation, modal focus, narrow sidebar, dark/light, no
   runtime exceptions or network requests (use separately authorized inspection,
   never log real private data). Capture synthetic evidence only.
7. Unload plugin, verify no continued tasks or network; remove only the exact
   disposable test directory after checking its resolved root. Do not change
   global Obsidian settings, user vaults or other files.

The automated test verifies fresh fixture isolation and exact artifact inventory,
not actual native runtime. The hosted CI builds/tests synthetic compiled host.
Native acceptance and real authorized independent Identity/Baton task and agent
roundtrip are distinct remaining gates. No community publication or real data.
