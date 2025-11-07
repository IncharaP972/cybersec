# Security Tools Installation Checker
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Security Tools Installation Check" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

$tools = @(
    @{Name="Nmap"; Command="nmap --version"; Required=$true},
    @{Name="Nuclei"; Command="nuclei -version"; Required=$true},
    @{Name="Subfinder"; Command="subfinder -version"; Required=$false},
    @{Name="FFUF"; Command="ffuf -V"; Required=$false},
    @{Name="GAU"; Command="gau --version"; Required=$false},
    @{Name="Nikto"; Command="nikto -Version"; Required=$false},
    @{Name="Node.js"; Command="node --version"; Required=$true}
)

$installed = 0
$required = 0

foreach ($tool in $tools) {
    Write-Host "Checking $($tool.Name)... " -NoNewline
    
    try {
        $output = Invoke-Expression $tool.Command 2>&1
        if ($LASTEXITCODE -eq 0 -or $output) {
            Write-Host "✓ INSTALLED" -ForegroundColor Green
            $installed++
        } else {
            throw
        }
    } catch {
        if ($tool.Required) {
            Write-Host "✗ MISSING (REQUIRED)" -ForegroundColor Red
            $required++
        } else {
            Write-Host "✗ MISSING (Optional)" -ForegroundColor Yellow
        }
    }
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "  Installed: $installed/$($tools.Count)" -ForegroundColor $(if($installed -eq $tools.Count){"Green"}else{"Yellow"})
Write-Host "  Missing Required: $required" -ForegroundColor $(if($required -eq 0){"Green"}else{"Red"})
Write-Host "========================================`n" -ForegroundColor Cyan

if ($required -gt 0) {
    Write-Host "⚠️  Install missing REQUIRED tools before running scans!" -ForegroundColor Red
} elseif ($installed -eq $tools.Count) {
    Write-Host "✅ All tools installed! Ready for production!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Optional tools missing. Basic scanning will work." -ForegroundColor Yellow
}
