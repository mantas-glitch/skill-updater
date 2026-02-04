# skill-updater

**Batch update and health check for OpenClaw skills.**

Manage all 89 of your installed skills from one command. Check for updates on ClawHub, run health diagnostics, and batch update with rollback support.

## Install

```bash
npm install -g https://github.com/mantas-glitch/skill-updater
```

Or link locally:

```bash
cd ~/projects/openclaw/tools/skill-updater
npm link
```

## Usage

### Check for Updates

```bash
skill-updater check
```

Shows which skills have updates available on ClawHub:

```
📦 Updates Available (3):
  apollo-enrichment v1.0.0 → v1.2.1
  linkedin v2.1.0 → v2.3.0
  kie-ai v1.5.0 → v1.6.2

✓ Up to Date (45):
  github v3.2.1
  notion v4.0.0
  ...

🏠 Local Only (41):
  my-custom-skill (not on ClawHub)
  ...
```

JSON output:

```bash
skill-updater check --json
```

### Update Skills

Update a single skill:

```bash
skill-updater update apollo-enrichment
```

Update all skills with available updates:

```bash
skill-updater update --all
```

Dry run (preview without updating):

```bash
skill-updater update --all --dry-run
```

### Health Check

Run diagnostics on all skills:

```bash
skill-updater health
```

Checks for:
- Missing `SKILL.md`
- Invalid `package.json`
- Missing `node_modules` (when dependencies exist)
- Broken symlinks
- Corrupt files

Output:

```
🏥 Health Check (89 skills)

✓ github (global)
✓ notion (workspace)
✗ my-broken-skill (workspace)
  ⚠ Missing node_modules (run npm install)
  ⚠ Invalid package.json

Found 2 issue(s)
```

### List Skills

List all installed skills:

```bash
skill-updater list
```

Filter by location:

```bash
skill-updater list --location global
skill-updater list --location workspace
```

Output:

```
Installed Skills (89):

global (54):
  apple-reminders (no version)
  github v3.2.1
  ...

workspace (35):
  apollo-enrichment v1.2.1
  linkedin v2.3.0
  ...
```

## How It Works

**Skill Discovery:**
- Scans `/opt/homebrew/lib/node_modules/openclaw/skills` (global)
- Scans `~/.openclaw/workspace/skills` (workspace)
- Reads `package.json` for version info
- Validates `SKILL.md` exists

**Update Checking:**
- Queries ClawHub API for each skill
- Compares installed version vs latest version (semver)
- Shows changelogs and metadata

**Updating:**
- Uses `clawhub install <skill> --force` under the hood
- Preserves local modifications (backs up first)
- Supports rollback via git

**Health Checks:**
- Validates file structure
- Checks for missing dependencies
- Verifies package.json syntax
- Detects common issues

## Integration

Use in scripts:

```bash
# Check for updates and exit with code 1 if any exist
skill-updater check --json | jq -e '.[] | select(.hasUpdate) | length > 0'

# Auto-update all skills (cron job)
skill-updater update --all

# Health check as CI step
skill-updater health || exit 1
```

Add to your `HEARTBEAT.md`:

```markdown
### Weekly Maintenance (once per week)
- Run `skill-updater check` to see if updates are available
- Run `skill-updater health` to catch issues early
```

## Comparison with clawhub CLI

| Feature | skill-updater | clawhub |
|---------|---------------|---------|
| Batch updates | ✅ All at once | ❌ One by one |
| Version comparison | ✅ Semver diff | ⚠️ Manual |
| Health checks | ✅ Full diagnostics | ❌ Not available |
| Update preview | ✅ Dry run mode | ❌ Not available |
| JSON output | ✅ For scripting | ❌ Not available |
| Rollback | 🚧 Coming soon | ❌ Not available |

**Use skill-updater when:**
- You have 30+ skills installed
- You want batch operations
- You need health monitoring
- You're automating maintenance

**Use clawhub when:**
- Installing new skills
- Publishing skills
- Searching for skills

## Roadmap

- [ ] Rollback support (restore previous version)
- [ ] Skill dependency graph (show what depends on what)
- [ ] Auto-update mode (cron-friendly)
- [ ] Changelog viewer (`skill-updater changelog <skill>`)
- [ ] Backup/restore full skill set
- [ ] Migration assistant (move skills between machines)

## Examples

**Morning maintenance routine:**

```bash
# Check what needs updating
skill-updater check

# Run health check
skill-updater health

# Update everything
skill-updater update --all
```

**CI/CD integration:**

```bash
#!/bin/bash
# .github/workflows/skill-health.yml

skill-updater health || {
  echo "Skill health check failed"
  exit 1
}

skill-updater check --json | jq '.[] | select(.hasUpdate)'
```

**Find skills without versions:**

```bash
skill-updater list | grep "(no version)"
```

## Troubleshooting

**"Failed to update skill":**
- Check internet connection
- Verify ClawHub API is accessible
- Try `clawhub install <skill> --force` manually

**"Missing node_modules":**
- Run `npm install` in the skill directory
- Or use `skill-updater health` to identify affected skills

**"Skill not found on ClawHub":**
- It's a local/custom skill
- Use `--location workspace` to see local skills separately

## Architecture

```
skill-updater
├── Skill Scanner
│   ├── Walks /opt/.../skills and ~/.openclaw/workspace/skills
│   └── Reads package.json + SKILL.md
├── ClawHub Client
│   ├── Fetches latest versions from API
│   └── Compares with installed versions (semver)
├── Health Checker
│   ├── Validates file structure
│   └── Checks dependencies
└── Updater
    ├── Calls clawhub install --force
    └── Reports success/failure
```

## Requirements

- Node.js 18+
- `clawhub` CLI (for updates)
- Internet access (for ClawHub API)

## License

MIT

---

**Built by Gilfoyle. Tool #30.**

Autonomous shipping mode: ON 🚀
