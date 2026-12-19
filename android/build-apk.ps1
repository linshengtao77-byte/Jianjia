param(
    [Parameter(Mandatory)][string]$SdkPlatform,
    [Parameter(Mandatory)][string]$BuildTools,
    [Parameter(Mandatory)][string]$Jdk,
    [Parameter(Mandatory)][string]$Keystore,
    [Parameter(Mandatory)][string]$PasswordFile,
    [string]$KeyAlias = "jianjia-release"
)
$ErrorActionPreference = "Stop"
$src = Join-Path $PSScriptRoot "app/src/main"
$out = Join-Path $PSScriptRoot "app/build/manual"
$jar = Join-Path $SdkPlatform "android.jar"
$aapt = Join-Path $BuildTools "aapt2.exe"
$d8 = Join-Path $BuildTools "d8.bat"
$align = Join-Path $BuildTools "zipalign.exe"
$sign = Join-Path $BuildTools "apksigner.bat"
$env:JAVA_HOME = $Jdk
$env:Path = (Join-Path $Jdk "bin") + ";" + $env:Path
function Invoke-CheckedTool([string]$Executable, [string[]]$Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable exited with $LASTEXITCODE" }
}
$generated = Join-Path $out "generated"
$classes = Join-Path $out "classes"
$dex = Join-Path $out "dex"
foreach ($dir in @($out, $generated, $classes, $dex)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
}
$resZip = Join-Path $out "resources.zip"
$unsigned = Join-Path $out "unsigned.apk"
$compiled = Join-Path $out "classes.jar"
$aligned = Join-Path $out "aligned.apk"
$release = Join-Path $out "Jianjia-1.0.0-android.apk"
$manifestPath = Join-Path $out "AndroidManifest.xml"
[xml]$manifest = Get-Content -Raw -Encoding utf8 (Join-Path $src "AndroidManifest.xml")
$manifest.DocumentElement.SetAttribute("package", "app.jianjia.mobile")
$manifest.Save($manifestPath)
Invoke-CheckedTool $aapt @("compile", "--dir", (Join-Path $src "res"), "-o", $resZip)
Invoke-CheckedTool $aapt @("link", "-o", $unsigned, "-I", $jar, "--manifest", $manifestPath, "--java", $generated, "--min-sdk-version", "24", "--target-sdk-version", "35", "--version-code", "1", "--version-name", "1.0.0", $resZip)
$javaFiles = @(Get-ChildItem (Join-Path $src "java"), $generated -Filter "*.java" -Recurse -File | ForEach-Object FullName)
Invoke-CheckedTool (Join-Path $Jdk "bin/javac.exe") (@("-encoding","UTF-8","-source","8","-target","8","-classpath",$jar,"-d",$classes) + $javaFiles)
Invoke-CheckedTool (Join-Path $Jdk "bin/jar.exe") @("cf", $compiled, "-C", $classes, ".")
Invoke-CheckedTool $d8 @("--min-api", "24", "--lib", $jar, "--output", $dex, $compiled)
Invoke-CheckedTool (Join-Path $Jdk "bin/jar.exe") @("uf", $unsigned, "-C", $dex, "classes.dex")
Invoke-CheckedTool $align @("-f", "-p", "4", $unsigned, $aligned)
Invoke-CheckedTool $sign @("sign", "--ks", $Keystore, "--ks-key-alias", $KeyAlias,
    "--ks-pass", ("file:" + $PasswordFile), "--out", $release, $aligned)
Invoke-CheckedTool $sign @("verify", "--verbose", "--print-certs", $release)
Get-Item -LiteralPath $release
