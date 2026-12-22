$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$destination = Join-Path $PSScriptRoot "whisper"
New-Item -ItemType Directory -Force $destination | Out-Null
$temp = Join-Path ([System.IO.Path]::GetTempPath()) ("BroadCutWhisper-" + [guid]::NewGuid())
New-Item -ItemType Directory $temp | Out-Null
try {
  Invoke-WebRequest "https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.3/whisper-bin-x64.zip" -OutFile (Join-Path $temp "release.zip")
  Expand-Archive -LiteralPath (Join-Path $temp "release.zip") -DestinationPath (Join-Path $temp "release")
  $cli = Get-ChildItem (Join-Path $temp "release") -Recurse -Filter "whisper-cli.exe" | Select-Object -First 1
  if (!$cli) { throw "Whisper CLI was not found." }
  foreach ($name in @("whisper-cli.exe", "whisper.dll", "ggml.dll", "ggml-base.dll", "ggml-cpu.dll")) {
    Copy-Item (Join-Path $cli.DirectoryName $name) -Destination $destination -Force
  }
  Invoke-WebRequest "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin" -OutFile (Join-Path $destination "ggml-small-q5_1.bin")
  Invoke-WebRequest "https://raw.githubusercontent.com/ggml-org/whisper.cpp/v1.8.3/LICENSE" -OutFile (Join-Path $destination "LICENSE-whisper-cpp.txt")
} finally {
  Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host "Local speech engine prepared."
