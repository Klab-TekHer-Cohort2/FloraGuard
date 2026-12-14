$ErrorActionPreference = 'Stop'

$envPath = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path -LiteralPath $envPath)) {
    throw "Missing $envPath"
}

$secureApiKey = Read-Host 'Enter your Africa''s Talking API key' -AsSecureString
$apiKeyPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureApiKey)
try {
    $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($apiKeyPtr).Trim()
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($apiKeyPtr)
}

if (-not $apiKey) {
    throw 'Africa''s Talking API key cannot be empty.'
}

$content = [System.IO.File]::ReadAllText($envPath)
$values = @{
    AFRICASTALKING_USERNAME = 'sandbox'
    AFRICASTALKING_APPLICATION_NAME = 'sandbox'
    AFRICASTALKING_VOICE_NUMBER = '+250788509090'
    AFRICASTALKING_API_KEY = $apiKey
}

foreach ($name in $values.Keys) {
    $pattern = '(?m)^' + [Regex]::Escape($name) + '=.*$'
    $line = $name + '=' + $values[$name]
    if ($content -match $pattern) {
        $content = [Regex]::Replace($content, $pattern, [System.Text.RegularExpressions.MatchEvaluator] {
            param($match)
            return $line
        })
    } else {
        $content = $content.TrimEnd() + [Environment]::NewLine + $line + [Environment]::NewLine
    }
}

$utf8WithoutBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($envPath, $content, $utf8WithoutBom)

Write-Host 'Africa''s Talking IVR account fields saved locally. The API key was not printed.'
