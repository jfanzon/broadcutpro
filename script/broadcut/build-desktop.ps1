$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$web = Join-Path $root 'apps\web'
$destination = Join-Path $root 'work\BroadCutDesktop'
if (Test-Path $destination) { throw "Destination already exists: $destination. Choose an empty checkout or move that folder first." }
$webPackage = Get-Content (Join-Path $web 'package.json') -Raw | ConvertFrom-Json
$version = [string]$webPackage.version
$commit = $env:BROADCUT_GIT_COMMIT
if ([string]::IsNullOrWhiteSpace($commit)) {
    try { $commit = (& git -C $root rev-parse HEAD 2>$null).Trim() } catch { $commit = '' }
}
if ([string]::IsNullOrWhiteSpace($version) -or [string]::IsNullOrWhiteSpace($commit)) {
    throw 'Build stamp requires an app version and git commit. Run from a Git checkout or set BROADCUT_GIT_COMMIT.'
}
$builtAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
$buildInfo = @{ version = $version; commit = $commit; builtAt = $builtAt }
$env:NEXT_PUBLIC_BROADCUT_VERSION = $version
$env:NEXT_PUBLIC_BROADCUT_COMMIT = $commit
$env:NEXT_PUBLIC_BROADCUT_BUILD_TIMESTAMP = $builtAt
if (!(Test-Path (Join-Path $web "whisper\ggml-small-q5_1.bin"))) { throw "Run apps/web/prepare-offline-model.ps1 first." }
if (!(Test-Path (Join-Path $web "models\Xenova\clip-vit-base-patch32\onnx\model_quantized.onnx"))) { throw "Run apps/web/prepare-visual-model.ps1 first." }
$node = (Get-Command node.exe).Source
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path $csc)) { throw 'The .NET Framework C# compiler is required.' }
$env:BROADCUT_BUILD = '1'
$env:NEXT_PUBLIC_MARBLE_API_URL = 'http://localhost:3000'
$env:DATABASE_URL = 'postgres://localhost:5432/broadcut'
$env:BETTER_AUTH_SECRET = 'local-unused-placeholder'
$env:UPSTASH_REDIS_REST_URL = 'http://localhost:3000'
$env:UPSTASH_REDIS_REST_TOKEN = 'local'
$env:MARBLE_WORKSPACE_KEY = 'local'
$env:FREESOUND_CLIENT_ID = 'local'
$env:FREESOUND_API_KEY = 'local'
$next = Join-Path $web 'node_modules\next\dist\bin\next'
if (!(Test-Path $next)) { $next = Join-Path $root 'node_modules\next\dist\bin\next' }
Push-Location $web
try {
    $nextDist = Join-Path $web '.next'
    if (Test-Path $nextDist) { Remove-Item -LiteralPath $nextDist -Recurse -Force }
    & $node $next build --webpack
    if ($LASTEXITCODE -ne 0) { throw 'Next build failed. If a WebAssembly file is missing, copy it from .next/server/chunks/static/wasm to .next/server/static/wasm and retry.' }
} finally { Pop-Location }
Copy-Item (Join-Path $web '.next\standalone') $destination -Recurse
New-Item -ItemType Directory -Force (Join-Path $destination "public") | Out-Null
Get-ChildItem (Join-Path $web "public") -Force | Copy-Item -Destination (Join-Path $destination "public") -Recurse -Force
New-Item -ItemType Directory -Force (Join-Path $destination ".next\static") | Out-Null
Get-ChildItem (Join-Path $web ".next\static") -Force | Copy-Item -Destination (Join-Path $destination ".next\static") -Recurse -Force
New-Item -ItemType Directory -Force (Join-Path $destination "models") | Out-Null
Get-ChildItem (Join-Path $web "models") -Force | Copy-Item -Destination (Join-Path $destination "models") -Recurse -Force
New-Item -ItemType Directory -Force (Join-Path $destination "whisper") | Out-Null
Get-ChildItem (Join-Path $web "whisper") -Force | Copy-Item -Destination (Join-Path $destination "whisper") -Recurse -Force
Set-Content -LiteralPath (Join-Path $destination 'broadcut-build-info.json') -Value ($buildInfo | ConvertTo-Json -Compress) -Encoding utf8
Set-Content -LiteralPath (Join-Path $destination 'build-stamp.cjs') -Encoding utf8 -Value @'
const fs = require('node:fs');
const path = require('node:path');
const build = require('./broadcut-build-info.json');
const line = `BroadCut Pro ${build.version} | ${build.commit} | ${build.builtAt}\n`;
process.stdout.write(line);
const logPath = path.join(process.env.LOCALAPPDATA || process.cwd(), 'BroadCutPro', 'startup.log');
fs.mkdirSync(path.dirname(logPath), { recursive: true });
if (fs.existsSync(logPath) && fs.statSync(logPath).size >= 131072) {
  const rotatedPath = `${logPath}.1`;
  if (fs.existsSync(rotatedPath)) fs.unlinkSync(rotatedPath);
  fs.renameSync(logPath, rotatedPath);
}
fs.appendFileSync(logPath, line, 'utf8');
'@
Copy-Item $node (Join-Path $destination 'node.exe')
$transformers = Join-Path $web 'node_modules\@huggingface\transformers\dist\transformers.node.cjs'
if (!(Test-Path $transformers)) { $transformers = Join-Path $root 'node_modules\@huggingface\transformers\dist\transformers.node.cjs' }
$transformersTarget = Join-Path $destination 'node_modules\@huggingface\transformers\dist'
New-Item -ItemType Directory -Force $transformersTarget | Out-Null
Copy-Item -LiteralPath $transformers -Destination (Join-Path $transformersTarget 'transformers.node.cjs') -Force
$ffmpeg = (Get-Command ffmpeg.exe).Source
$ffprobe = (Get-Command ffprobe.exe).Source
$codecDir = Join-Path $destination 'ffmpeg'
New-Item -ItemType Directory -Force $codecDir | Out-Null
Copy-Item -LiteralPath $ffmpeg -Destination (Join-Path $codecDir 'ffmpeg.exe')
Copy-Item -LiteralPath $ffprobe -Destination (Join-Path $codecDir 'ffprobe.exe')
if ($env:BROADCUT_FFMPEG_LICENSE) {
    Copy-Item -LiteralPath $env:BROADCUT_FFMPEG_LICENSE -Destination (Join-Path $codecDir 'LICENSE.txt')
}
Copy-Item (Join-Path $root "LICENSE") (Join-Path $destination "LICENSE-OpenCut.txt")
Copy-Item (Join-Path $root "BROADCUT.md") (Join-Path $destination "BROADCUT.md")
Copy-Item (Join-Path $root "CHANGELOG.md") (Join-Path $destination "CHANGELOG.md")
Copy-Item (Join-Path $root "THIRD-PARTY-CLIP-LICENSE.txt") (Join-Path $destination "THIRD-PARTY-CLIP-LICENSE.txt")
& $csc /nologo /target:winexe /reference:System.Windows.Forms.dll "/win32icon:$web\public\favicon.ico" "/out:$destination\BroadCutPro.exe" (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }
Write-Host "Desktop folder ready at $destination"


