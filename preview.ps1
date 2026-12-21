param([int]$Port = 18810)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:HOST='127.0.0.1'
$env:PORT="$Port"
if (Test-Path -LiteralPath '.env.local') {
    foreach ($line in (Get-Content -LiteralPath '.env.local')) {
        if ($line -match '^(SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|FIREBASE_API_KEY|FIREBASE_AUTH_DOMAIN|FIREBASE_PROJECT_ID|FIREBASE_APP_ID)=(.+)$') {
            [Environment]::SetEnvironmentVariable($Matches[1],$Matches[2].Trim(),'Process')
        }
    }
}
New-Item -ItemType Directory -Path build -Force | Out-Null
foreach ($line in (Get-Content -LiteralPath 'Dockerfile')) {
    if ($line -match '^ADD --checksum=sha256:([0-9a-f]{64}) (https://\S+) (build/[a-zA-Z0-9.-]+)$') {
        $sha=$Matches[1]
        $uri=$Matches[2]
        $dest=$Matches[3]
        if (!(Test-Path -LiteralPath $dest)) {
            Invoke-WebRequest -Uri $uri -OutFile $dest
        }
        if ((Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash -ne $sha) {
            throw "Dependency checksum mismatch for $dest"
        }
    }
}
$jdk = 'C:\Program Files\Java\jdk-21\bin'
$compiler = if (Test-Path -LiteralPath "$jdk\javac.exe") {"$jdk\javac.exe"} else {'javac.exe'}
$runtime = if (Test-Path -LiteralPath "$jdk\java.exe") {"$jdk\java.exe"} else {'java.exe'}
& $compiler -encoding UTF-8 -cp 'build/*' -d build Index.java Models.java Server.java
if ($LASTEXITCODE -ne 0) {throw 'Compilation failed'}
Write-Host "Local preview at http://localhost:$Port"
& $runtime -Xmx192m -cp 'build/*;build' Server
