## Summary
<!-- What check plugin or improvement does this PR add? Link the issue if applicable, e.g. Closes #3 -->

## Checklist
- [ ] Zero new runtime dependencies (`package.json` `dependencies` remains empty)
- [ ] Cross-platform safe (Linux, macOS, Windows)
- [ ] Never reads `.env` secret files or logs secret environment variable values
- [ ] Added unit tests covering pass and failure cases
- [ ] `npm run typecheck && npm test` passes locally
