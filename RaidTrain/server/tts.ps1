# Erzeugt eine Bahnhofsdurchsage als WAV mit einer deutschen Windows-Stimme.
# Eingaben über Umgebungsvariablen (keine Befehlsinjektion möglich): RT_TEXT, RT_OUT
# Bevorzugt die natürlicheren OneCore-Stimmen (Katja/Hedda), sonst SAPI (System.Speech).
$ErrorActionPreference = 'Stop'
$text = $env:RT_TEXT
$out = $env:RT_OUT
if (-not $text -or -not $out) { throw 'RT_TEXT/RT_OUT fehlen' }

function Get-Ssml([string]$lang, [string]$t) {
  $parts = $t -split '(?<=[\.!\?])\s+'
  $body = ($parts | ForEach-Object { [System.Security.SecurityElement]::Escape($_) + '<break time="450ms"/>' }) -join ' '
  return "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='$lang'><prosody rate='-8%' pitch='-2%'>$body</prosody></speak>"
}

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  $voices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like 'de-*' }
  if (-not $voices) { throw 'keine deutsche OneCore-Stimme' }
  $voice = ($voices | Sort-Object { if ($_.DisplayName -match 'Katja') { 0 } elseif ($_.DisplayName -match 'Hedda') { 1 } else { 2 } })[0]
  $synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
  $synth.Voice = $voice
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $op = $synth.SynthesizeSsmlToStreamAsync((Get-Ssml $voice.Language $text))
  $task = $asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($op))
  $stream = $task.Result
  $read = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $fs = [System.IO.File]::Create($out)
  $read.CopyTo($fs)
  $fs.Close()
  Write-Output ("OK OneCore " + $voice.DisplayName)
}
catch {
  Add-Type -AssemblyName System.Speech
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $de = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'de-*' } | Select-Object -First 1
  if (-not $de) { throw 'Keine deutsche Stimme installiert.' }
  $s.SelectVoice($de.VoiceInfo.Name)
  $s.SetOutputToWaveFile($out)
  $s.SpeakSsml((Get-Ssml $de.VoiceInfo.Culture.Name $text))
  $s.Dispose()
  Write-Output ("OK SAPI " + $de.VoiceInfo.Name)
}
