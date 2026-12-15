$ErrorActionPreference = "Stop"

param(
    [string]$DatabasePath = "C:\opt\floraguard\backend\data\floraguard.db",
    [string]$UploadDirectory = "C:\opt\floraguard\backend\data\uploads",
    [string]$BackupDirectory = "C:\opt\floraguard\backups",
    [int]$RetentionDays = 30
)

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
New-Item -ItemType Directory -Force -Path $BackupDirectory | Out-Null

if (-not (Test-Path -LiteralPath $DatabasePath)) {
    throw "Database not found: $DatabasePath"
}
if (-not (Test-Path -LiteralPath $UploadDirectory)) {
    throw "Upload directory not found: $UploadDirectory"
}

$databaseArchive = Join-Path $BackupDirectory "floraguard-db-$timestamp.zip"
$uploadArchive = Join-Path $BackupDirectory "floraguard-uploads-$timestamp.zip"

Compress-Archive -LiteralPath $DatabasePath -DestinationPath $databaseArchive -Force
Compress-Archive -LiteralPath $UploadDirectory -DestinationPath $uploadArchive -Force

Get-ChildItem -LiteralPath $BackupDirectory -File |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } |
    Remove-Item -Force

Write-Output "Database backup: $databaseArchive"
Write-Output "Upload backup: $uploadArchive"
