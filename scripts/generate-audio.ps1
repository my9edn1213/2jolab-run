#Requires -Version 5.1
<#
.SYNOPSIS
  Generate TOEIC Part 2 sample WAV files via Windows SAPI (System.Speech).

.DESCRIPTION
  Reads prompts from public/content/part2-sample.json (or embedded fallbacks),
  synthesizes en-US speech in Part 2 order:
    question -> pause -> (A) -> response -> (B) -> response -> (C) -> response
  Uses separate voices for the prompt and the response choices when available.
  Writes WAV under public/audio/part2/ at 22.05 kHz 16-bit mono.
#>
[CmdletBinding()]
param(
  [string]$RepoRoot = "",
  [int]$SampleRate = 22050,
  [int]$PauseAfterPromptMs = 900,
  [int]$PauseAfterLabelMs = 350,
  [int]$PauseBetweenChoicesMs = 700
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($RepoRoot)) {
  $scriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
  $RepoRoot = (Resolve-Path (Join-Path $scriptDir "..")).Path
}

Add-Type -AssemblyName System.Speech

function Get-EnUsVoices {
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {
    $voices = @($synth.GetInstalledVoices() |
      Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like "en-*" } |
      ForEach-Object { $_.VoiceInfo })
    return $voices
  }
  finally {
    $synth.Dispose()
  }
}

function Select-VoicePair([System.Speech.Synthesis.VoiceInfo[]]$Voices) {
  if (-not $Voices -or $Voices.Count -eq 0) {
    throw "No English (en-*) SAPI voices found. Install an en-US voice (e.g. Microsoft Zira / David) and retry."
  }

  $preferredPrompt = @("Microsoft David Desktop", "Microsoft Mark", "Microsoft David")
  $preferredResponse = @("Microsoft Zira Desktop", "Microsoft Zira", "Microsoft Eva")

  $prompt = $null
  foreach ($name in $preferredPrompt) {
    $prompt = $Voices | Where-Object { $_.Name -eq $name } | Select-Object -First 1
    if ($prompt) { break }
  }
  if (-not $prompt) {
    $prompt = $Voices | Where-Object { $_.Gender -eq "Male" } | Select-Object -First 1
  }
  if (-not $prompt) { $prompt = $Voices[0] }

  $response = $null
  foreach ($name in $preferredResponse) {
    $response = $Voices | Where-Object { $_.Name -eq $name -and $_.Name -ne $prompt.Name } | Select-Object -First 1
    if ($response) { break }
  }
  if (-not $response) {
    $response = $Voices | Where-Object { $_.Name -ne $prompt.Name } | Select-Object -First 1
  }
  if (-not $response) { $response = $prompt }

  return [PSCustomObject]@{
    PromptVoice   = $prompt.Name
    ResponseVoice = $response.Name
  }
}

function Escape-XmlText([string]$Text) {
  return ($Text -replace "&", "&amp;" -replace "<", "&lt;" -replace ">", "&gt;" -replace '"', "&quot;" -replace "'", "&apos;")
}

function New-Part2Ssml {
  param(
    [string]$PromptVoice,
    [string]$ResponseVoice,
    [string]$Question,
    [string[]]$Choices,
    [int]$PauseAfterPromptMs,
    [int]$PauseAfterLabelMs,
    [int]$PauseBetweenChoicesMs
  )

  $q = Escape-XmlText $Question
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append('<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">')
  [void]$sb.Append("<voice name=`"$PromptVoice`">$q</voice>")
  [void]$sb.Append("<break time=`"${PauseAfterPromptMs}ms`"/>")

  $labels = @("A", "B", "C")
  for ($i = 0; $i -lt 3; $i++) {
    $label = $labels[$i]
    $choice = Escape-XmlText $Choices[$i]
    [void]$sb.Append("<voice name=`"$ResponseVoice`">")
    [void]$sb.Append("$label.")
    [void]$sb.Append("<break time=`"${PauseAfterLabelMs}ms`"/>")
    [void]$sb.Append($choice)
    [void]$sb.Append("</voice>")
    if ($i -lt 2) {
      [void]$sb.Append("<break time=`"${PauseBetweenChoicesMs}ms`"/>")
    }
  }

  [void]$sb.Append("</speak>")
  return $sb.ToString()
}

function Write-SpeechWav {
  param(
    [string]$Path,
    [string]$Ssml,
    [int]$SampleRate
  )

  $dir = Split-Path -Parent $Path
  if (-not (Test-Path $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }

  $format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
    $SampleRate,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
  )

  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {
    $synth.SetOutputToWaveFile($Path, $format)
    $synth.SpeakSsml($Ssml)
  }
  finally {
    $synth.SetOutputToNull()
    $synth.Dispose()
  }
}

# TOEIC Part 2 style responses paired with part2-sample.json questions.
# Schema only stores the prompt transcript; full spoken script lives here.
$Scripts = @{
  "q01" = @{
    Question = "Where is the nearest subway station from here?"
    Choices  = @(
      "It's about two blocks that way.",
      "Yes, I take the subway every day.",
      "The train leaves at noon."
    )
  }
  "q02" = @{
    Question = "Would you mind closing the window a little?"
    Choices  = @(
      "The weather looks nice today.",
      "No, not at all.",
      "I already mailed the invoice."
    )
  }
  "q03" = @{
    Question = "When does the afternoon meeting start?"
    Choices  = @(
      "In the conference room.",
      "Yes, every afternoon.",
      "At three o'clock."
    )
  }
  "q04" = @{
    Question = "Who will present the sales report tomorrow?"
    Choices  = @(
      "Ms. Tanaka is scheduled to.",
      "It's in the main hall.",
      "Tomorrow afternoon."
    )
  }
  "q05" = @{
    Question = "Have you finished reviewing the contract yet?"
    Choices  = @(
      "The contract is for two years.",
      "Yes, I sent my comments this morning.",
      "The meeting room is upstairs."
    )
  }
}

$manifestPath = Join-Path $RepoRoot "public\content\part2-sample.json"
if (-not (Test-Path $manifestPath)) {
  throw "Manifest not found: $manifestPath"
}

$manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
$outDir = Join-Path $RepoRoot "public\audio\part2"

$voices = Get-EnUsVoices
$pair = Select-VoicePair $voices
Write-Host "Prompt voice:   $($pair.PromptVoice)"
Write-Host "Response voice: $($pair.ResponseVoice)"
Write-Host "Sample rate:    $SampleRate Hz mono"

$results = @()

foreach ($item in $manifest.items) {
  $id = $item.id
  if (-not $Scripts.ContainsKey($id)) {
    throw "No speech script defined for item id '$id'."
  }

  $expectedRel = "audio/part2/$id.wav"
  if ($item.audioUrl -ne $expectedRel -and $item.audioUrl -ne "/$expectedRel") {
    Write-Warning "audioUrl mismatch for ${id}: '$($item.audioUrl)' (expected '$expectedRel')"
  }

  $script = $Scripts[$id]
  # Prefer manifest transcript for the question so JSON and audio stay aligned.
  $question = if ($item.transcript) { [string]$item.transcript } else { $script.Question }

  $ssml = New-Part2Ssml `
    -PromptVoice $pair.PromptVoice `
    -ResponseVoice $pair.ResponseVoice `
    -Question $question `
    -Choices $script.Choices `
    -PauseAfterPromptMs $PauseAfterPromptMs `
    -PauseAfterLabelMs $PauseAfterLabelMs `
    -PauseBetweenChoicesMs $PauseBetweenChoicesMs

  $outPath = Join-Path $outDir "$id.wav"
  Write-SpeechWav -Path $outPath -Ssml $ssml -SampleRate $SampleRate

  $info = Get-Item $outPath
  # PCM WAV duration: (fileSize - 44) / (sampleRate * channels * bits/8)
  $dataBytes = [Math]::Max(0, $info.Length - 44)
  $bytesPerSec = $SampleRate * 1 * 2
  $durationSec = [Math]::Round($dataBytes / $bytesPerSec, 2)

  if ($info.Length -gt 1MB) {
    throw "Output too large ($([Math]::Round($info.Length/1MB, 2)) MB): $outPath. Lower SampleRate and retry."
  }

  $row = [PSCustomObject]@{
    Id       = $id
    Path     = $outPath
    Bytes    = $info.Length
    Duration = $durationSec
  }
  $results += $row
  Write-Host ("Wrote {0}  {1,8} bytes  {2,5}s" -f $id, $info.Length, $durationSec)
}

Write-Host ""
Write-Host "Done. Voices: prompt=$($pair.PromptVoice); response=$($pair.ResponseVoice)"
$results | Format-Table -AutoSize
