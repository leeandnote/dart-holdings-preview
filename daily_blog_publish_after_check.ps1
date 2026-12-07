param(
  [string]$ReportDate = "",
  [int]$PriceDays = 120,
  [int]$PublishDays = 90,
  [int]$BackfillDays = 7,
  [switch]$SkipDeploy,
  [switch]$SendSocialCards,
  [switch]$SendTelegramCards,
  [switch]$PostXCards,
  [switch]$PostThreadsCards,
  [switch]$PostInstagramCards,
  [switch]$PostYouTubeShort,
  [switch]$AllowWarnings
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$dartConfig = Join-Path $root "dart_config.local.ps1"
if (Test-Path -LiteralPath $dartConfig) { . $dartConfig }

$userHome = if ($env:USERPROFILE) { $env:USERPROFILE } else { $HOME }
$bundledNode = Join-Path $userHome ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
$bundledPnpm = Join-Path $userHome ".cache\codex-runtimes\codex-primary-runtime\dependencies\bin\fallback\pnpm.cmd"

if (Test-Path -LiteralPath $bundledNode) {
  $node = $bundledNode
  $nodeDir = Split-Path -Parent $node
  $env:Path = "$nodeDir;$env:Path"
} else {
  $node = "node"
}

if (Test-Path -LiteralPath $bundledPnpm) {
  $pnpm = $bundledPnpm
} else {
  $pnpm = "pnpm"
}

try {
  & $node --version | Out-Null
} catch {
  throw "Node.js not found. Install Node.js or use the bundled Codex runtime."
}

if (-not $ReportDate) {
  $kstNow = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(9))
  $ReportDate = $kstNow.ToString("yyyyMMdd")
}

function Invoke-Step([string]$Title, [scriptblock]$Action) {
  Write-Host ""
  Write-Host "== $Title ==" -ForegroundColor Cyan
  & $Action
}

function Read-HealthReport {
  $reportPath = Join-Path $root "site\reports\site_health_report.json"
  if (-not (Test-Path -LiteralPath $reportPath)) {
    throw "Health report was not generated: $reportPath"
  }
  return Get-Content -LiteralPath $reportPath -Raw -Encoding UTF8 | ConvertFrom-Json
}

Invoke-Step "1. Convex price gap repair" {
  & $node (Join-Path $root "repair_convex_price_gaps.mjs") --days $PriceDays
}

Invoke-Step "1b. Sync Convex holdings fallback" {
  & $node (Join-Path $root "sync_convex_holdings_fallback.mjs")
  if ($LASTEXITCODE -ne 0) { throw "Convex holdings fallback sync failed" }
}



Invoke-Step "2. Refresh contract disclosure signals" {
  if ([string]::IsNullOrWhiteSpace($env:DART_API_KEY)) {
    Write-Host "DART_API_KEY missing. Contract disclosure refresh skipped." -ForegroundColor Yellow
  } else {
    $shell = if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" }
    & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root "disclosure_signals.ps1") -BgnDe ([datetime]::ParseExact($ReportDate, "yyyyMMdd", $null).AddDays(-7).ToString("yyyyMMdd")) -EndDe $ReportDate -ApiKey $env:DART_API_KEY -MaxSearchPages 20 -MaxCandidates 260 -MaxDocuments 80 -JsonOut (Join-Path $root "site\data\disclosure_signals.json")
    if ($LASTEXITCODE -ne 0) {
      Write-Warning "Contract disclosure signal refresh failed for $ReportDate. Blog generation will continue with Convex and the last verified static contract data."
    }
    & $node (Join-Path $root "sync_convex_price_targets.mjs") --days 30
    if ($LASTEXITCODE -ne 0) { throw "Price target sync failed" }
    # 전 종목 최근 종가(장 마감 기준)를 먼저 갱신한다. 실패해도 발행은 계속하고 아래 네이버 현재가로 보완한다.
    & $node (Join-Path $root "update_recent_prices.js") --concurrency 8 --timeout-ms 15000
    if ($LASTEXITCODE -ne 0) { Write-Warning "Recent close refresh failed; continuing with Naver current prices." }
    & $node (Join-Path $root "update_naver_current_prices.mjs") --concurrency 24
    if ($LASTEXITCODE -ne 0) { throw "Naver current price update failed" }
  }
}

Invoke-Step "2b. Re-sync Convex holdings after contract refresh" {
  & $node (Join-Path $root "sync_convex_holdings_fallback.mjs")
  if ($LASTEXITCODE -ne 0) { throw "Post-contract holdings fallback sync failed" }
}

Invoke-Step "2c. Repair price gaps for newly synchronized holdings" {
  & $node (Join-Path $root "repair_convex_price_gaps.mjs") --days $PriceDays
  if ($LASTEXITCODE -ne 0) { throw "Post-sync price gap repair failed" }
}

Invoke-Step "2d. Refresh verified major-event snapshot" {
  & $node --input-type=module -e "import {refreshMajorSnapshot} from './renewal_data.mjs'; await refreshMajorSnapshot('site',{allowLive:true});"
  if ($LASTEXITCODE -ne 0) { throw "Major-event snapshot refresh failed" }
}

Invoke-Step "3. Generate daily blog pages with backfill" {
  $targetDate = [datetime]::ParseExact($ReportDate, "yyyyMMdd", $null)
  $dates = [System.Collections.Generic.HashSet[string]]::new()
  for ($i = 0; $i -lt $BackfillDays; $i++) {
    [void]$dates.Add($targetDate.AddDays(-$i).ToString("yyyyMMdd"))
  }

  foreach ($queryPath in @("dart:listDailyReportDates", "dart:listExecutiveDailyReportDates")) {
    try {
      $body = @{ path = $queryPath; args = @{}; format = "json" } | ConvertTo-Json -Depth 5
      $convexUrl = if ([string]::IsNullOrWhiteSpace($env:CONVEX_URL)) { "https://quiet-cardinal-118.convex.cloud" } else { $env:CONVEX_URL.TrimEnd('/') }
      $response = Invoke-RestMethod -Uri "$convexUrl/api/query" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 30
      if ($response.status -eq "success") {
        foreach ($dateValue in @($response.value)) {
          $normalized = ([string]$dateValue) -replace "\D", ""
          if ($normalized.Length -eq 8) { [void]$dates.Add($normalized) }
        }
      }
    } catch {
      Write-Host "Could not read available dates from $queryPath. Calendar backfill continues: $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }

  $localLatest = Join-Path $root "site\data\latest.json"
  if (Test-Path -LiteralPath $localLatest) {
    try {
      $localRows = (Get-Content -LiteralPath $localLatest -Raw -Encoding UTF8 | ConvertFrom-Json).rows
      foreach ($row in @($localRows)) {
        $normalized = ([string]$row.'접수일') -replace "\D", ""
        if ($normalized.Length -eq 8) { [void]$dates.Add($normalized) }
      }
    } catch {
      Write-Host "Could not read local 5% report dates: $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }

  foreach ($dateText in @($dates) | Sort-Object -Descending | Select-Object -First ([Math]::Max($BackfillDays * 3, 21))) {
    Write-Host "Generating blog pages for $dateText"
    & $node (Join-Path $root "generate_daily_blog.mjs") $dateText
    if ($LASTEXITCODE -ne 0) {
      throw "Blog generation failed for $dateText"
    }
  }

  & $node (Join-Path $root "generate_issue_analysis.mjs")
  if ($LASTEXITCODE -ne 0) { throw "Issue analysis generation failed" }
}

Invoke-Step "4. Build Cloudflare Pages output" {
  & $node (Join-Path $root "prepare_cloudflare_pages.mjs") --days=$PublishDays
  if ($LASTEXITCODE -ne 0) { throw "Cloudflare Pages build failed" }
}

Invoke-Step "5. Site data health check" {
  & $node (Join-Path $root "site_health_check.mjs")
  if ($LASTEXITCODE -ne 0) { throw "Site data health check failed" }
}

$health = Read-HealthReport
$errors = [int]$health.counts.errors
$warnings = [int]$health.counts.warnings

Write-Host ""
Write-Host "Health summary: errors=$errors warnings=$warnings" -ForegroundColor Yellow

if ($errors -gt 0) {
  Write-Host "Publishing stopped because blocking data errors remain." -ForegroundColor Red
  Write-Host "Check: site\reports\site_health_report.md"
  Get-Content -LiteralPath (Join-Path $root "site\reports\site_health_report.md") -Encoding UTF8
  exit 1
}

if ($warnings -gt 0) {
  Write-Host "Warnings remain; publishing continues because blocking errors are zero." -ForegroundColor Yellow
  Write-Host "Check: site\reports\site_health_report.md"
}

if ($SkipDeploy) {
  Write-Host "SkipDeploy enabled. Build completed but Cloudflare deployment was skipped."
  exit 0
}

try {
  & $pnpm --version | Out-Null
} catch {
  throw "pnpm not found. Install pnpm or use the bundled Codex runtime."
}

Invoke-Step "6. Deploy to Cloudflare Pages" {
  & $pnpm dlx wrangler pages deploy (Join-Path $root "public_dist") --project-name leeandnote --branch main
  if ($LASTEXITCODE -ne 0) { throw "Cloudflare Pages deploy failed" }
}

if ($SendSocialCards) {
  Invoke-Step "7. Send Telegram social summary cards" {
    $env:LEEANDNOTE_PNPM = $pnpm
    $socialArgs = @($ReportDate)
    if (-not $SendTelegramCards) {
      $socialArgs += "--skip-telegram"
    }
    if ($PostXCards) {
      $socialArgs += "--x"
    }
    if ($PostThreadsCards) {
      $socialArgs += "--threads"
    }
    if ($PostInstagramCards) {
      $socialArgs += "--instagram"
    }
    if ($PostYouTubeShort) {
      $socialArgs += "--youtube"
    }
    & $node (Join-Path $root "send_daily_social_cards.mjs") @socialArgs
    if ($LASTEXITCODE -ne 0) {
      throw "Social summary card send/post failed for $ReportDate"
    }
  }
}

Write-Host ""
Write-Host "Skip Telegram contracts text summary by request. Social summary cards remain enabled when requested." -ForegroundColor DarkGray

Write-Host ""
Write-Host "Daily checked blog publish complete." -ForegroundColor Green





