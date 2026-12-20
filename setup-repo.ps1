# Sets up a GitHub repository for this folder, for example after the old repository is lost.
# It installs the tools, signs in to GitHub, pushes the files to a new or existing repository,
# and adds the secrets that the desktop and Android releases need.
# Run it with setup-repo.bat, or in PowerShell: .\setup-repo.ps1
# You can run it again at any time. Steps that are already done are skipped or only updated.

# Windows PowerShell 5.1 turns error output of programs into script errors under 'Stop'.
# The script checks exit codes itself and stops with throw.
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

$UpdateKey = Join-Path $HOME '.tauri\nihongotracker.key'
# Files that must never reach GitHub.
$SecretPattern = '(\.key|\.key\.pub|\.keystore|\.jks|\.env|\.env\.[a-z]+|client_secret\.json)$'

function Write-Step([string]$Text) {
    Write-Host ''
    Write-Host "== $Text ==" -ForegroundColor Cyan
}

function Test-Yes([string]$Question, [bool]$Default = $true) {
    $hint = if ($Default) { '[Y/n]' } else { '[y/N]' }
    $answer = Read-Host "$Question $hint"
    if ([string]::IsNullOrWhiteSpace($answer)) { return $Default }
    return $answer -match '^[yY]'
}

function Read-Text([string]$Question, [string]$Default = '') {
    $prompt = if ($Default) { "$Question [$Default]" } else { $Question }
    $answer = Read-Host $prompt
    if ([string]::IsNullOrWhiteSpace($answer)) { return $Default }
    # A path copied from Explorer has quotes around it.
    return $answer.Trim().Trim('"')
}

function Read-Secret([string]$Question) {
    $secure = Read-Host $Question -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

# Runs a program and stops the script when the program fails.
function Invoke-Native([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "This command failed: $Program $($Arguments -join ' ')" }
}

function Update-PathFromSystem {
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $user = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machine;$user"
}

function Install-Tool([string]$Command, [string]$WingetId, [string]$Name) {
    if (Get-Command $Command -ErrorAction SilentlyContinue) { return }
    # A tool installed after this window opened is on the saved PATH only.
    Update-PathFromSystem
    if (Get-Command $Command -ErrorAction SilentlyContinue) { return }
    if (-not (Test-Yes "$Name is not installed. Install it now with winget?")) {
        throw "Install $Name and run this script again."
    }
    & winget install --exact --id $WingetId --accept-source-agreements --accept-package-agreements
    # winget returns 0x8A15002B when the package is installed and has no upgrade.
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne -1978335189) {
        throw "This command failed: winget install --exact --id $WingetId"
    }
    Update-PathFromSystem
    if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) {
        throw "$Name is installed, but this window cannot find it yet. Close the window and run the script again."
    }
}

# The error text does not show the value, because the value is a secret.
function Set-RepoSecret([string]$Repo, [string]$Name, [string]$Value) {
    & gh secret set $Name --repo $Repo --body $Value
    if ($LASTEXITCODE -ne 0) { throw "Could not set the secret $Name in $Repo." }
}

# ---------------------------------------------------------------------------

Write-Step 'Tools'
Install-Tool 'git' 'Git.Git' 'Git'
Install-Tool 'gh' 'GitHub.cli' 'GitHub CLI'
Install-Tool 'node' 'OpenJS.NodeJS.LTS' 'Node.js'
Write-Host 'Git, GitHub CLI, and Node.js are ready.'

Write-Step 'GitHub sign-in'
& gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'A browser window opens. Sign in to GitHub there.'
    Invoke-Native 'gh' @('auth', 'login', '--web', '--git-protocol', 'https', '--scopes', 'workflow')
}
# Git needs the workflow scope to push the files in .github/workflows.
if (-not ((& gh auth status 2>&1 | Out-String) -match 'workflow')) {
    Write-Host 'GitHub asks again, so that this computer can push workflow files.'
    Invoke-Native 'gh' @('auth', 'refresh', '--hostname', 'github.com', '--scopes', 'workflow')
}
Invoke-Native 'gh' @('auth', 'setup-git')
$login = (& gh api user --jq .login).Trim()
Write-Host "Signed in as $login."

Write-Step 'Local repository'
if (-not (Test-Path -LiteralPath '.git')) {
    Invoke-Native 'git' @('init', '--initial-branch=main')
}
if (-not (& git config user.name)) {
    Invoke-Native 'git' @('config', 'user.name', (Read-Text 'Name for your commits' $login))
}
if (-not (& git config user.email)) {
    $email = Read-Text 'Email for your commits' "$login@users.noreply.github.com"
    Invoke-Native 'git' @('config', 'user.email', $email)
}
Invoke-Native 'git' @('add', '--all')
$secretFiles = @(& git diff --cached --name-only | Where-Object { $_ -match $SecretPattern })
if ($secretFiles.Count -gt 0) {
    Invoke-Native 'git' @('reset', '--quiet')
    Write-Host 'These files look like keys or passwords:' -ForegroundColor Red
    $secretFiles | ForEach-Object { Write-Host "  $_" }
    throw 'Move them out of this folder, or add them to .gitignore, and run the script again.'
}
& git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    $message = Read-Text 'There are changes that are not committed. Commit message' 'Set up the repository'
    Invoke-Native 'git' @('commit', '--quiet', '--message', $message)
}
$branch = (& git branch --show-current).Trim()
if (-not $branch) { throw 'The repository has no current branch. Check out a branch and run the script again.' }

Write-Step 'GitHub repository'
$repo = $null
$origin = (& git remote get-url origin 2>$null)
if ($origin) {
    & git ls-remote origin *> $null
    if ($LASTEXITCODE -eq 0 -and (Test-Yes "Use the existing repository $origin?")) {
        # Give the origin URL. Without it, gh can choose the upstream remote.
        $repo = (& gh repo view $origin --json nameWithOwner --jq .nameWithOwner).Trim()
    } else {
        Invoke-Native 'git' @('remote', 'remove', 'origin')
    }
}
if (-not $repo) {
    $name = Read-Text 'Name of the new GitHub repository' "$login/NihongoTracker"
    Write-Host 'The repository is public, because installed apps download updates without a sign-in.'
    Invoke-Native 'gh' @('repo', 'create', $name, '--public', '--source', '.', '--remote', 'origin')
    $repo = $name
}
# Tags are not pushed: each desktop-v and android-v tag would start a release build.
Invoke-Native 'git' @('push', '--set-upstream', 'origin', $branch)
$visibility = (& gh repo view $repo --json visibility --jq .visibility).Trim()
if ($visibility -ne 'PUBLIC') {
    Write-Host "$repo is $($visibility.ToLower()). Installed apps cannot download updates from it." -ForegroundColor Yellow
    if (Test-Yes 'Make it public?') {
        Invoke-Native 'gh' @('repo', 'edit', $repo, '--visibility', 'public', '--accept-visibility-change-consequences')
    }
}
Write-Host "The files are on https://github.com/$repo"

Write-Step 'Desktop update key'
if (-not (Test-Path -LiteralPath $UpdateKey)) {
    $existing = Read-Text "No key at $UpdateKey. Path of your key file, or Enter to make a new key"
    if ($existing) {
        New-Item -ItemType Directory -Force -Path (Split-Path $UpdateKey) -ErrorAction Stop | Out-Null
        Copy-Item -LiteralPath $existing -Destination $UpdateKey -ErrorAction Stop
        Copy-Item -LiteralPath "$existing.pub" -Destination "$UpdateKey.pub" -ErrorAction Stop
    } else {
        Write-Host 'Apps that are already installed only accept updates signed with their old key.' -ForegroundColor Yellow
        Write-Host 'With a new key, install the next version by hand on each computer.' -ForegroundColor Yellow
        if (-not (Test-Yes 'Make a new key?')) { throw 'Find the old key and run the script again.' }
        New-Item -ItemType Directory -Force -Path (Split-Path $UpdateKey) -ErrorAction Stop | Out-Null
        Push-Location App
        try {
            if (-not (Test-Path 'node_modules')) { Invoke-Native 'npm' @('ci', '--no-audit', '--no-fund') }
            Write-Host 'Choose a password for the key, or press Enter twice for none.'
            Invoke-Native 'npx' @('tauri', 'signer', 'generate', '--write-keys', $UpdateKey)
        } finally { Pop-Location }
        Write-Host "Keep a copy of $UpdateKey and its .pub file outside this computer." -ForegroundColor Yellow
    }
}
$password = Read-Secret 'Password of the update key (Enter if it has none)'
Set-RepoSecret $repo 'TAURI_SIGNING_PRIVATE_KEY' (Get-Content -Raw -LiteralPath $UpdateKey -ErrorAction Stop).Trim()
if ($password) {
    Set-RepoSecret $repo 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD' $password
} else {
    & gh secret delete TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo $repo *> $null
}
Invoke-Native 'gh' @('variable', 'set', 'NT_UPDATE_PUBKEY', '--repo', $repo, '--body', (Get-Content -Raw -LiteralPath "$UpdateKey.pub" -ErrorAction Stop).Trim())
Write-Host 'The desktop release workflow can sign updates now.'

Write-Step 'Android signing (optional)'
$keystore = Read-Text 'Path of your Android release.keystore, or Enter to skip'
if ($keystore) {
    $bytes = [IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $keystore -ErrorAction Stop).Path)
    $storePassword = Read-Secret 'Keystore password'
    $alias = Read-Text 'Key alias' 'nihongo'
    $keyPassword = Read-Secret 'Key password (Enter if it is the keystore password)'
    if (-not $keyPassword) { $keyPassword = $storePassword }
    Set-RepoSecret $repo 'ANDROID_KEYSTORE_BASE64' ([Convert]::ToBase64String($bytes))
    Set-RepoSecret $repo 'ANDROID_KEYSTORE_PASSWORD' $storePassword
    Set-RepoSecret $repo 'ANDROID_KEY_ALIAS' $alias
    Set-RepoSecret $repo 'ANDROID_KEY_PASSWORD' $keyPassword
    Write-Host 'The Android release workflow can sign APKs now.'
} else {
    Write-Host 'Skipped. Android releases give a test APK until these secrets exist.'
}

Write-Step 'Windows installer (optional)'
if (Test-Yes 'Build the installer on this computer now? It needs Rust and takes some minutes.' $false) {
    Invoke-Native 'cmd' @('/c', 'build-app.bat')
}

Write-Step 'Done'
Write-Host "To release a desktop version, push a tag:"
Write-Host "  git tag desktop-v0.1.0"
Write-Host "  git push origin desktop-v0.1.0"
Write-Host "Then watch the build on https://github.com/$repo/actions"
