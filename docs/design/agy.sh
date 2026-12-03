#!/usr/bin/env bash
# Run an Antigravity CLI task from a markdown file. Usage: bash docs/design/agy.sh <task.md> <log>
AGY="/c/Users/Luke/AppData/Local/Microsoft/WinGet/Packages/Google.AntigravityCLI_Microsoft.Winget.Source_8wekyb3d8bbwe/agy.exe"
"$AGY" -p "$(cat "$1")" --mode accept-edits > "$2" 2>&1
echo "exit $?"
