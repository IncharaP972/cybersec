# Nuclei Installation Script
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Installing Nuclei..." -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Create directory
$toolsDir = "C:\SecurityTools"
if (!(Test-Path $toolsDir)) {
    New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null
    Write-Host "✓ Created $toolsDir" -ForegroundColor Green
}

# Download Nuclei
Write-Host "Downloading Nuclei..." -ForegroundColor Yellow
$nucleiUrl = "https://github.com/projectdiscovery/nuclei/releases/download/v3.1.0/nuclei_3.1.0_windows_amd64.zip"
$zipPath = "$toolsDir\nuclei.zip"

try {
    Invoke-WebRequest -Uri $nucleiUrl -OutFile $zipPath -UseBasicParsing
    Write-Host "✓ Downloaded Nuclei" -ForegroundColor Green
    
    # Extract
    Write-Host "Extracting..." -ForegroundColor Yellow
    Expand-Archive -Path $zipPath -DestinationPath $toolsDir -Force
    Remove-Item $zipPath
    Write-Host "✓ Extracted Nuclei" -ForegroundColor Green
    
    # Test
    Write-Host "`nTesting Nuclei..." -ForegroundColor Yellow
    $nucleiPath = "$toolsDir\nuclei.exe"
    if (Test-Path $nucleiPath) {
        & $nucleiPath -version
        Write-Host "`n✓ Nuclei installed successfully!" -ForegroundColor Green
        Write-Host "`nNuclei location: $nucleiPath" -ForegroundColor Cyan
    }
} catch {
    Write-Host "✗ Error: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Installation Complete!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan
