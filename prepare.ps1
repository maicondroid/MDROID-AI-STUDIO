$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force dist/runtime | Out-Null
$base='https://nodejs.org/dist/v24.15.0'
curl.exe -fsSL "$base/SHASUMS256.txt" -o dist/runtime/sums.txt
if($LASTEXITCODE){throw 'SHA256'}
foreach($target in 'darwin-arm64','darwin-x64','linux-x64'){
 $name="node-v24.15.0-$target.tar.gz"
 $path="dist/runtime/$name"
 curl.exe -fsSL "$base/$name" -o $path
 if($LASTEXITCODE){throw $target}
 $hash=(Get-FileHash $path).Hash
 if(!(Select-String -Path dist/runtime/sums.txt -SimpleMatch "$hash  $name")){throw 'Hash'}
 tar.exe -xzf $path -C dist/runtime "node-v24.15.0-$target/bin/node" "node-v24.15.0-$target/LICENSE"
 if($LASTEXITCODE){throw 'tar'}
}
npm.cmd install --prefix dist/runtime --force --no-audit --no-fund --ignore-scripts @node-llama-cpp/mac-arm64-metal@3.22.4 @node-llama-cpp/mac-x64@3.22.4 @node-llama-cpp/linux-x64@3.22.4 @node-llama-cpp/linux-x64-vulkan@3.22.4 @napi-rs/canvas-linux-x64-gnu@1.2.1 @napi-rs/canvas-darwin-x64@1.2.1 @napi-rs/canvas-darwin-arm64@1.2.1
