$ErrorActionPreference = 'Stop'
$dir = Join-Path $PSScriptRoot 'models\Xenova\clip-vit-base-patch32'
New-Item -ItemType Directory -Force (Join-Path $dir 'onnx') | Out-Null
$base = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523'
foreach ($file in @('config.json','merges.txt','preprocessor_config.json','special_tokens_map.json','tokenizer.json','tokenizer_config.json','vocab.json','onnx/model_quantized.onnx')) {
  $target = Join-Path $dir $file
  if (!(Test-Path $target)) {
    & curl.exe -L --fail --retry 2 --silent --show-error "$base/$file" -o $target
    if ($LASTEXITCODE -ne 0) { throw "Model download failed for $file" }
  }
}
Write-Host 'Local visual matching model is ready.'