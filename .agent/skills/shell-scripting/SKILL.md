# Shell Scripting Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Bash and PowerShell scripting patterns  
> **Updated**: February 5, 2026

---

## Overview

This skill provides shell scripting patterns for both Bash (Linux/macOS) and PowerShell (Windows), covering automation, system administration, and development workflows.

---

## Bash Fundamentals

### Script Template

```bash
#!/usr/bin/env bash
set -euo pipefail  # Exit on error, undefined vars, pipe failures
IFS=$'\n\t'        # Safe word splitting

# Constants
readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly LOG_FILE="/tmp/script-$(date +%Y%m%d).log"

# Functions
log() {
  echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

error() {
  echo "[ERROR] $*" >&2
  exit 1
}

# Cleanup on exit
cleanup() {
  log "Cleaning up..."
}
trap cleanup EXIT

# Main
main() {
  log "Starting script..."
  # Your code here
  log "Done!"
}

main "$@"
```

### Variables

```bash
# Variable assignment (no spaces around =)
name="BeSync"
count=42

# String interpolation
echo "Hello, ${name}!"
echo "Count is $count"

# Default values
foo="${BAR:-default_value}"    # Use default if BAR unset
foo="${BAR:=default_value}"    # Set BAR if unset
foo="${BAR:?'BAR is required'}" # Error if BAR unset
```

### Arrays

```bash
# Indexed array
files=("file1.txt" "file2.txt" "file3.txt")
echo "${files[0]}"     # First element
echo "${files[@]}"     # All elements
echo "${#files[@]}"    # Array length

# Associative array
declare -A config
config[host]="localhost"
config[port]="3000"
echo "${config[host]}:${config[port]}"
```

### Conditionals

```bash
# File tests
if [[ -f "$file" ]]; then echo "File exists"; fi
if [[ -d "$dir" ]]; then echo "Directory exists"; fi
if [[ -r "$file" ]]; then echo "File is readable"; fi
if [[ -w "$file" ]]; then echo "File is writable"; fi
if [[ -x "$file" ]]; then echo "File is executable"; fi

# String tests
if [[ -z "$var" ]]; then echo "Empty/unset"; fi
if [[ -n "$var" ]]; then echo "Not empty"; fi
if [[ "$a" == "$b" ]]; then echo "Equal"; fi
if [[ "$a" != "$b" ]]; then echo "Not equal"; fi
if [[ "$a" =~ ^[0-9]+$ ]]; then echo "Is number"; fi

# Numeric tests
if (( a > b )); then echo "Greater"; fi
if (( count >= 10 )); then echo "At least 10"; fi
```

### Loops

```bash
# For loop
for file in *.txt; do
  echo "Processing $file"
done

# For loop with range
for i in {1..5}; do
  echo "Iteration $i"
done

# While loop
while read -r line; do
  echo "$line"
done < input.txt

# While with counter
count=0
while (( count < 10 )); do
  echo "$count"
  ((count++))
done
```

---

## PowerShell Fundamentals

### Script Template

```powershell
#Requires -Version 7.0
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Constants
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogFile = Join-Path $env:TEMP "script-$(Get-Date -Format 'yyyyMMdd').log"

# Functions
function Write-Log {
    param([string]$Message)
    $timestamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    "[$timestamp] $Message" | Tee-Object -FilePath $LogFile -Append
}

function Write-ErrorAndExit {
    param([string]$Message)
    Write-Error $Message
    exit 1
}

# Main
try {
    Write-Log "Starting script..."
    # Your code here
    Write-Log "Done!"
}
catch {
    Write-ErrorAndExit "Script failed: $_"
}
finally {
    Write-Log "Cleaning up..."
}
```

### Variables

```powershell
# Variable assignment
$name = "BeSync"
$count = 42

# String interpolation
Write-Host "Hello, $name!"
Write-Host "Count is $($count * 2)"  # Expression

# Environment variables
$env:PATH
$env:HOME = "C:\Users\Dev"
```

### Arrays and Hashtables

```powershell
# Array
$files = @("file1.txt", "file2.txt", "file3.txt")
$files[0]           # First element
$files.Count        # Array length
$files += "file4.txt"  # Add element

# Hashtable
$config = @{
    Host = "localhost"
    Port = 3000
}
$config.Host
$config["Port"]
```

### Conditionals

```powershell
# File tests
if (Test-Path $file) { "File exists" }
if (Test-Path $dir -PathType Container) { "Directory exists" }

# String tests
if ([string]::IsNullOrEmpty($var)) { "Empty or null" }
if ($a -eq $b) { "Equal" }
if ($a -ne $b) { "Not equal" }
if ($a -match "^\d+$") { "Is number" }

# Numeric tests
if ($a -gt $b) { "Greater" }
if ($count -ge 10) { "At least 10" }
```

### Loops

```powershell
# ForEach-Object (pipeline)
Get-ChildItem *.txt | ForEach-Object {
    Write-Host "Processing $($_.Name)"
}

# foreach statement
foreach ($file in $files) {
    Write-Host "Processing $file"
}

# For loop
for ($i = 0; $i -lt 5; $i++) {
    Write-Host "Iteration $i"
}

# While loop
$count = 0
while ($count -lt 10) {
    Write-Host $count
    $count++
}
```

---

## Common Tasks

### Bash Examples

```bash
# Find and replace in files
find . -name "*.ts" -exec sed -i 's/oldText/newText/g' {} +

# Count lines of code
find . -name "*.ts" | xargs wc -l | tail -1

# Watch file changes
while inotifywait -e modify src/; do
  pnpm build
done

# JSON processing with jq
curl -s api.example.com/users | jq '.data[].name'

# Parallel execution
parallel -j4 convert {} {.}.png ::: *.jpg
```

### PowerShell Examples

```powershell
# Find and replace in files
Get-ChildItem -Recurse -Filter *.ts | ForEach-Object {
    (Get-Content $_) -replace 'oldText', 'newText' | Set-Content $_
}

# Count lines of code
Get-ChildItem -Recurse -Filter *.ts | Get-Content | Measure-Object -Line

# Watch file changes
$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = ".\src"
$watcher.EnableRaisingEvents = $true
Register-ObjectEvent $watcher Changed -Action { pnpm build }

# JSON processing
Invoke-RestMethod api.example.com/users |
    Select-Object -ExpandProperty data |
    ForEach-Object { $_.name }

# Parallel execution (PowerShell 7+)
1..10 | ForEach-Object -Parallel { Start-Sleep 1; "Job $_" } -ThrottleLimit 4
```

---

## Cross-Platform Scripts

### package.json Scripts

```json
{
  "scripts": {
    "dev": "node scripts/dev.mjs",
    "clean": "node -e \"require('fs').rmSync('dist',{recursive:true,force:true})\"",
    "setup": "node scripts/setup.mjs"
  }
}
```

### Node.js Script for Cross-Platform

```javascript
// scripts/setup.mjs
import { execSync } from 'child_process';
import { platform } from 'os';

const isWindows = platform() === 'win32';

// Cross-platform commands
const commands = {
  copy: isWindows ? 'copy' : 'cp',
  remove: isWindows ? 'rmdir /s /q' : 'rm -rf',
};

execSync(`${commands.copy} .env.example .env`, { stdio: 'inherit' });
```

---

## BeSync Automation Scripts

```bash
# scripts/dev.sh - Start development environment
#!/usr/bin/env bash
set -euo pipefail

echo "🚀 Starting BeSync development environment..."

# Start Docker services
docker compose up -d db redis

# Wait for database
until docker compose exec db pg_isready; do
  echo "Waiting for database..."
  sleep 2
done

# Run migrations
pnpm prisma migrate dev

# Start API
pnpm start:dev
```

```powershell
# scripts/dev.ps1 - Windows equivalent
$ErrorActionPreference = "Stop"

Write-Host "🚀 Starting BeSync development environment..." -ForegroundColor Cyan

# Start Docker services
docker compose up -d db redis

# Wait for database
do {
    Write-Host "Waiting for database..."
    Start-Sleep -Seconds 2
} until (docker compose exec db pg_isready)

# Run migrations
pnpm prisma migrate dev

# Start API
pnpm start:dev
```

---

## Quick Reference

### Bash
| Syntax | Purpose |
|:-------|:--------|
| `${var:-default}` | Default value |
| `[[ -f file ]]` | File exists |
| `$@` | All arguments |
| `set -euo pipefail` | Strict mode |

### PowerShell
| Syntax | Purpose |
|:-------|:--------|
| `$ErrorActionPreference = "Stop"` | Strict mode |
| `Test-Path $file` | Path exists |
| `$args` | All arguments |
| `ForEach-Object` | Pipeline iteration |
