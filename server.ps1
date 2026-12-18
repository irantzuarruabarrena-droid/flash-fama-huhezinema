param(
  [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Serializer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$Serializer.MaxJsonLength = 20971520

$ACT_DURATIONS = @{
  1 = 360
  2 = 1200
  3 = 240
}

$ACT_LABELS = @{
  1 = "I. ekitaldia: Aurreko gelak"
  2 = "II. ekitaldia: VIP festa"
  3 = "III. ekitaldia: Amaiera"
}

$HEADLINE_TEMPLATES = @{
  "Sebastián Yatra" = @{
    1 = @{
      headline = "«ZER DAGO VIP GUNEAN? SEBASTIÁN YATRA JARRERA EZKUTUAN HARRAPATU DUTE»"
      subhead = "Lehen flash distira HUHEZINEMAko VIP festan. Topaketa sekretu bati buruzko lehen zurrumurruak berehala zabaldu dira aretoan."
      trend = "#YatraZurrumurrua"
    }
    2 = @{
      headline = "«TOPAKETA SEKRETUA? YATRAK IKUSTEA NAHI EZ ZUEN IRUDIA ZABALDU DA!»"
      subhead = "Algoritmoak testuingurutik kanpoko gaueko irudia biderkatu du. Sare sozialetan Aitanari buruzko susmoak sutan daude."
      trend = "#YatraVIP"
    }
    3 = @{
      headline = "«AZKEN ORDUA! HIRUGARREN ARGAZKI HONEK ERABAT INGURATZEN DU SEBASTIÁN YATRA»"
      subhead = "Kontrastatu gabeko irudien jarioak joerak leherrarazi ditu segundotan. Presio mediatikoa puntu kritikoan dago."
      trend = "#YatraEskandalua"
    }
    4 = @{
      headline = "«MUNDU MAILAKO ESKLUSIBA! HUHEZINEMA AFTERPARTYKO SEKRETUA AGERIAN!»"
      subhead = "Lau argazki balioztatuta. Sistemak gaueko zati solteak mundu mailako azal geldiezin bihurtu ditu azalpenik iritsi aurretik."
      trend = "#FlashEtaFamaMunduan"
    }
  }
  "Rosalía" = @{
    1 = @{
      headline = "«ARAZO TEKNIKOA ALA PLAYBACKA? ROSALÍAREN LEHEN IRUDIAK ZONALDE PRIBATUAN»"
      subhead = "HUHEZINEMAko atzekaldeko flash iheskor batek gaueko emanaldiari buruzko lehen esamesak piztu ditu."
      trend = "#RosalíaZuzenean"
    }
    2 = @{
      headline = "«ESKLUSIBA! MUGIMENDU SUSMAGARRIAK ROSALÍAREN ATZEKALDEKO GUNEAN»"
      subhead = "Infiltratutako prentsak testuingurutik ateratako argazkia zabaldu du, mikrofonoari buruzko zurrumurruak handitzen diren bitartean."
      trend = "#RosalíaVIP"
    }
    3 = @{
      headline = "«AZKEN ORDUA! ROSALÍAREN BERTSIO OFIZIALA DARDARATZEN DUEN FLASHA!»"
      subhead = "Tabloide digitalek egiaztatu gabeko zantzuak gurutzatzen dituzte. Leherketa mediatikotik argazki bakarrera."
      trend = "#HUHEZINEMAEskandalua"
    }
    4 = @{
      headline = "«MUNDU MAILAKO ESKLUSIBA! HUHEZINEMAKO ESKANDALUA EZTANDA EGIN DU!»"
      subhead = "Lau inpaktu baieztatuta. Makineria sentsazionalistak aretoko pantailaren kontrol osoa hartu du."
      trend = "#RosalíaEsklusiba"
    }
  }
}

function Get-NowMs {
  return [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
}

function New-Mission($id, $title, $detail) {
  return @{
    id = $id
    title = $title
    detail = $detail
    completed = $false
  }
}

function New-InitialState {
  $now = Get-NowMs
  $photosList = New-Object System.Collections.ArrayList

  $yatraMissions = New-Object System.Collections.ArrayList
  [void]$yatraMissions.Add((New-Mission "y1" "1. misioa - Topaketa diskretua" "Aitanaren panpina lekuz aldatu"))
  [void]$yatraMissions.Add((New-Mission "y2" "2. misioa - Kode ezkutua" "Kutxaren kodea aurkitu"))
  [void]$yatraMissions.Add((New-Mission "y3" "3. misioa - Argazkia berreskuratu" "Argazki konprometitua atera eta gorde"))
  [void]$yatraMissions.Add((New-Mission "y4" "4. misioa - Mezu sekretua" "Ohar konprometitua aurkitu eta kendu"))

  $rosaliaMissions = New-Object System.Collections.ArrayList
  [void]$rosaliaMissions.Add((New-Mission "r1" "1. misioa - Pendrivea berreskuratu" "Pendrivea aurkitu eta gorde"))
  [void]$rosaliaMissions.Add((New-Mission "r2" "2. misioa - Txosten konfidentziala" "Ahots-txostena aurkitu eta ezkutatu"))
  [void]$rosaliaMissions.Add((New-Mission "r3" "3. misioa - Mikrofonoa aldatu" "Benetako mikrofonoa playbackekoarekin ordezkatu"))
  [void]$rosaliaMissions.Add((New-Mission "r4" "4. misioa - Probak seguru entregatu" "Pendrivea entrega-puntura eraman"))

  return @{
    version = 1
    updatedAt = $now
    session = @{
      currentAct = 2
      actLabel = $ACT_LABELS[2]
      timerSeconds = $ACT_DURATIONS[2]
      timerRunning = $false
      lastTickAt = $null
      timeExpired = $false
      controlsLocked = $false
      winner = $null
      winReason = ""
      famososScore = 0
      paparazzisScore = 0
    }
    celebrities = @{
      yatra = @{
        id = "yatra"
        name = "Sebastián Yatra"
        rumor = "Aitanarekin maitasun sekretuaren zurrumurrua"
        lives = 4
        maxLives = 4
        missions = $yatraMissions
      }
      rosalia = @{
        id = "rosalia"
        name = "Rosalía"
        rumor = "Zuzeneko playbackaren zurrumurrua"
        lives = 4
        maxLives = 4
        missions = $rosaliaMissions
      }
    }
    paparazzis = @{
      paparazzi_yatra = @{
        id = "paparazzi_yatra"
        label = "1. paparazzia"
        targetCelebrity = "Sebastián Yatra"
        targetKey = "yatra"
        maxShots = 20
        shotsRemaining = 20
        burstSize = 2
        burstCount = 0
        cooldownUntil = $null
        penaltyUntil = $null
      }
      paparazzi_rosalia = @{
        id = "paparazzi_rosalia"
        label = "2. paparazzia"
        targetCelebrity = "Rosalía"
        targetKey = "rosalia"
        maxShots = 20
        shotsRemaining = 20
        burstSize = 2
        burstCount = 0
        cooldownUntil = $null
        penaltyUntil = $null
      }
    }
    photos = $photosList
    latestValidatedPhotoId = $null
  }
}

$script:GameState = New-InitialState
$script:SseClients = New-Object System.Collections.ArrayList

function New-RtcChannel($id) {
  return @{
    channelId = $id
    sessionId = $null
    offer = $null
    broadcasterCandidates = New-Object System.Collections.ArrayList
    answer = $null
    answerSessionId = $null
    viewerId = $null
    viewerCandidates = New-Object System.Collections.ArrayList
    restartForViewerId = $null
    audioRequested = $false
    mode = "idle"
    frameUrl = ""
    frameSeq = 0
    broadcasterSeenAt = $null
    viewerSeenAt = $null
  }
}

$script:RtcChannels = @{
  cam_c1 = New-RtcChannel "cam_c1"
  cam_c2 = New-RtcChannel "cam_c2"
  cam_p1 = New-RtcChannel "cam_p1"
  cam_p2 = New-RtcChannel "cam_p2"
}

function Invoke-RtcAction($body, [long]$nowMs) {
  if ($null -eq $body -or -not $body.ContainsKey("channelId")) { return $false }
  $cid = [string]$body["channelId"]
  if (-not $script:RtcChannels.ContainsKey($cid)) { return $false }
  $ch = $script:RtcChannels[$cid]
  $act = if ($body.ContainsKey("action")) { [string]$body["action"] } else { "" }

  switch ($act) {
    "offer" {
      $ch["sessionId"] = if ($body.ContainsKey("sessionId") -and $body["sessionId"]) { [string]$body["sessionId"] } else { "s-$nowMs" }
      $ch["offer"] = $body["offer"]
      $ch["broadcasterCandidates"] = New-Object System.Collections.ArrayList
      if ($body.ContainsKey("candidates") -and $null -ne $body["candidates"]) {
        foreach ($c in $body["candidates"]) { [void]$ch["broadcasterCandidates"].Add($c) }
      }
      $ch["answer"] = $null
      $ch["answerSessionId"] = $null
      $ch["viewerCandidates"] = New-Object System.Collections.ArrayList
      $ch["mode"] = "webrtc"
      $ch["broadcasterSeenAt"] = $nowMs
      return $true
    }
    "answer" {
      if ($null -eq $ch["sessionId"]) { return $false }
      if ($body.ContainsKey("sessionId") -and [string]$body["sessionId"] -ne $ch["sessionId"]) { return $false }
      $ch["answer"] = $body["answer"]
      $ch["answerSessionId"] = $ch["sessionId"]
      if ($body.ContainsKey("viewerId")) { $ch["viewerId"] = $body["viewerId"] }
      $ch["viewerSeenAt"] = $nowMs
      return $true
    }
    "ice" {
      $list = New-Object System.Collections.ArrayList
      if ($body.ContainsKey("candidates") -and $null -ne $body["candidates"]) {
        foreach ($c in $body["candidates"]) { [void]$list.Add($c) }
      } elseif ($body.ContainsKey("candidate") -and $null -ne $body["candidate"]) {
        [void]$list.Add($body["candidate"])
      }
      if ($list.Count -eq 0) { return $false }
      $role = if ($body.ContainsKey("role")) { [string]$body["role"] } else { "" }
      if ($role -eq "broadcaster") {
        foreach ($c in $list) { [void]$ch["broadcasterCandidates"].Add($c) }
        $ch["broadcasterSeenAt"] = $nowMs
        return $true
      } elseif ($role -eq "viewer") {
        foreach ($c in $list) { [void]$ch["viewerCandidates"].Add($c) }
        $ch["viewerSeenAt"] = $nowMs
        return $true
      }
      return $false
    }
    "frame" {
      if ($body.ContainsKey("sessionId") -and $body["sessionId"]) {
        if ($null -ne $ch["sessionId"] -and [string]$body["sessionId"] -ne $ch["sessionId"]) { return $false }
        if ($null -eq $ch["sessionId"]) { $ch["sessionId"] = [string]$body["sessionId"] }
      }
      $ch["mode"] = "frame"
      $ch["frameUrl"] = if ($body.ContainsKey("frameUrl")) { [string]$body["frameUrl"] } else { "" }
      $ch["frameSeq"] = [int]$ch["frameSeq"] + 1
      $ch["broadcasterSeenAt"] = $nowMs
      return $true
    }
    "heartbeat" {
      $ch["broadcasterSeenAt"] = $nowMs
      if ($body.ContainsKey("mode") -and $body["mode"]) { $ch["mode"] = [string]$body["mode"] }
      return $true
    }
    "audio" {
      $ch["audioRequested"] = [bool]$body["audioRequested"]
      $ch["viewerSeenAt"] = $nowMs
      return $true
    }
    "request_restart" {
      $ch["restartForViewerId"] = if ($body.ContainsKey("viewerId")) { [string]$body["viewerId"] } else { "v-$nowMs" }
      $ch["viewerSeenAt"] = $nowMs
      return $true
    }
    "stop" {
      $ch["sessionId"] = $null
      $ch["offer"] = $null
      $ch["answer"] = $null
      $ch["answerSessionId"] = $null
      $ch["broadcasterCandidates"] = New-Object System.Collections.ArrayList
      $ch["viewerCandidates"] = New-Object System.Collections.ArrayList
      $ch["frameUrl"] = ""
      $ch["mode"] = "idle"
      $ch["broadcasterSeenAt"] = 0
      return $true
    }
  }
  return $false
}

function Get-GeneratedHeadline($targetCelebrity, $level) {
  $lvl = [Math]::Max(1, [Math]::Min(4, [int]$level))
  if ($HEADLINE_TEMPLATES.ContainsKey($targetCelebrity)) {
    return $HEADLINE_TEMPLATES[$targetCelebrity][$lvl]
  }
  return $HEADLINE_TEMPLATES["Sebastián Yatra"][$lvl]
}

function Update-FamososScore {
  $completed = 0
  foreach ($key in @("yatra", "rosalia")) {
    foreach ($m in $script:GameState["celebrities"][$key]["missions"]) {
      if ($m["completed"]) { $completed++ }
    }
  }
  $script:GameState["session"]["famososScore"] = [Math]::Min(4, $completed)
}

function Test-WinConditions {
  $sess = $script:GameState["session"]
  if ($null -ne $sess["winner"]) { return }

  if ([int]$sess["paparazzisScore"] -ge 4) {
    $sess["winner"] = "paparazzis"
    $sess["winReason"] = "Paparazziek 4 argazki balioztatu dituzte azalean."
    $sess["currentAct"] = 3
    $sess["actLabel"] = $ACT_LABELS[3]
    $sess["timerRunning"] = $false
    $sess["lastTickAt"] = $null
    $sess["controlsLocked"] = $true
    return
  }

  if ([int]$sess["famososScore"] -ge 4) {
    $sess["winner"] = "famosos"
    $sess["winReason"] = "Ospetsuek 4 misio osatu dituzte agerian geratu aurretik."
    $sess["currentAct"] = 3
    $sess["actLabel"] = $ACT_LABELS[3]
    $sess["timerRunning"] = $false
    $sess["lastTickAt"] = $null
    $sess["controlsLocked"] = $true
  }
}

function Invoke-StateTick([long]$now) {
  $changed = $false
  foreach ($pKey in @("paparazzi_yatra", "paparazzi_rosalia")) {
    $p = $script:GameState["paparazzis"][$pKey]
    if ($null -ne $p["cooldownUntil"] -and $now -ge [long]$p["cooldownUntil"]) {
      $p["cooldownUntil"] = $null
      $p["burstCount"] = 0
      $changed = $true
    }
    if ($null -ne $p["penaltyUntil"] -and $now -ge [long]$p["penaltyUntil"]) {
      $p["penaltyUntil"] = $null
      $changed = $true
    }
  }

  $sess = $script:GameState["session"]
  if ($sess["timerRunning"] -and $null -ne $sess["lastTickAt"]) {
    $elapsedSec = [Math]::Floor(($now - [long]$sess["lastTickAt"]) / 1000)
    if ($elapsedSec -ge 1) {
      $nextRemaining = [Math]::Max(0, [int]$sess["timerSeconds"] - [int]$elapsedSec)
      $sess["timerSeconds"] = $nextRemaining
      $sess["lastTickAt"] = [long]$sess["lastTickAt"] + ([long]$elapsedSec * 1000)
      $changed = $true

      if ($nextRemaining -eq 0) {
        $sess["timerRunning"] = $false
        $sess["timeExpired"] = $true
        $sess["controlsLocked"] = $true
        $sess["currentAct"] = 3
        $sess["actLabel"] = $ACT_LABELS[3]
      }
    }
  }

  if ($changed) {
    $script:GameState["updatedAt"] = $now
    $script:GameState["version"] = [int]$script:GameState["version"] + 1
  }
  return $changed
}

function Invoke-GameAction($action) {
  $now = Get-NowMs
  [void](Invoke-StateTick $now)

  if ($null -eq $action -or -not $action.ContainsKey("type")) { return $false }
  $type = [string]$action["type"]
  $sess = $script:GameState["session"]
  $mutated = $false

  switch ($type) {
    "SET_ACT" {
      $act = [int]$action["act"]
      if ($ACT_DURATIONS.ContainsKey($act)) {
        $sess["currentAct"] = $act
        $sess["actLabel"] = $ACT_LABELS[$act]
        $sess["timerRunning"] = $false
        $sess["lastTickAt"] = $null
        $sess["timerSeconds"] = $ACT_DURATIONS[$act]
        $sess["timeExpired"] = $false
        if ($act -ne 3 -and $null -eq $sess["winner"]) {
          $sess["controlsLocked"] = $false
        }
        $mutated = $true
      }
    }
    "TIMER_START" {
      if (-not $sess["controlsLocked"] -and [int]$sess["timerSeconds"] -gt 0) {
        $sess["timerRunning"] = $true
        $sess["lastTickAt"] = $now
        $mutated = $true
      }
    }
    "TIMER_PAUSE" {
      $sess["timerRunning"] = $false
      $sess["lastTickAt"] = $null
      $mutated = $true
    }
    "TIMER_RESET" {
      $act = [int]$sess["currentAct"]
      if (-not $ACT_DURATIONS.ContainsKey($act)) { $act = 2 }
      $sess["timerRunning"] = $false
      $sess["lastTickAt"] = $null
      $sess["timerSeconds"] = $ACT_DURATIONS[$act]
      $sess["timeExpired"] = $false
      if ($null -eq $sess["winner"]) {
        $sess["controlsLocked"] = $false
      }
      $mutated = $true
    }
    "SUBMIT_PHOTO" {
      if ($sess["controlsLocked"]) { break }
      $papaId = [string]$action["paparazziId"]
      if (-not $script:GameState["paparazzis"].ContainsKey($papaId)) { break }
      $p = $script:GameState["paparazzis"][$papaId]

      $photoId = if ($action.ContainsKey("photoId") -and $action["photoId"]) {
        [string]$action["photoId"]
      } else {
        "foto-$now-" + ([guid]::NewGuid().ToString("N").Substring(0, 5))
      }

      # Idempotencia por photoId ante reintentos de cola offline
      $alreadyExists = $false
      foreach ($existing in $script:GameState["photos"]) {
        if ($existing["id"] -eq $photoId) {
          $alreadyExists = $true
          break
        }
      }
      if ($alreadyExists) { break }

      $shotTime = $now
      if ($action.ContainsKey("clientShotAt") -and $null -ne $action["clientShotAt"]) {
        $candidate = [long]$action["clientShotAt"]
        if ($candidate -gt 0 -and $candidate -le ($now + 5000)) {
          $shotTime = $candidate
        }
      }

      if ($null -ne $p["cooldownUntil"] -and $shotTime -ge [long]$p["cooldownUntil"]) {
        $p["cooldownUntil"] = $null
        $p["burstCount"] = 0
      }

      if ([int]$p["shotsRemaining"] -le 0) { break }
      if ($null -ne $p["cooldownUntil"] -and $shotTime -lt [long]$p["cooldownUntil"]) { break }
      if ($null -ne $p["penaltyUntil"] -and $shotTime -lt [long]$p["penaltyUntil"]) { break }

      $p["shotsRemaining"] = [int]$p["shotsRemaining"] - 1
      $p["burstCount"] = [int]$p["burstCount"] + 1
      if ([int]$p["burstCount"] -ge [int]$p["burstSize"] -and [int]$p["shotsRemaining"] -gt 0) {
        $p["cooldownUntil"] = $shotTime + 30000
      }

      $shotNumber = [int]$p["maxShots"] - [int]$p["shotsRemaining"]
      $photoTimestamp = if ($action.ContainsKey("timestamp") -and $action["timestamp"]) {
        [string]$action["timestamp"]
      } else {
        [DateTimeOffset]::UtcNow.ToString("o")
      }
      $photoTimeDisplay = if ($action.ContainsKey("timeDisplay") -and $action["timeDisplay"]) {
        [string]$action["timeDisplay"]
      } else {
        (Get-Date).ToString("HH:mm:ss")
      }

      $photoRecord = @{
        id = $photoId
        paparazziId = $papaId
        paparazziLabel = $p["label"]
        targetCelebrity = $p["targetCelebrity"]
        targetKey = $p["targetKey"]
        shotNumber = $shotNumber
        burstSlot = $p["burstCount"]
        imageUrl = if ($action.ContainsKey("imageUrl")) { [string]$action["imageUrl"] } else { "" }
        timestamp = $photoTimestamp
        timeDisplay = $photoTimeDisplay
        status = "pending"
        escalationLevel = $null
        generatedHeadline = $null
      }

      $script:GameState["photos"].Insert(0, $photoRecord)
      $mutated = $true
    }
    "REVIEW_PHOTO" {
      if ($sess["controlsLocked"]) { break }
      $photoId = [string]$action["photoId"]
      $decision = [string]$action["decision"]
      $targetPhoto = $null
      foreach ($item in $script:GameState["photos"]) {
        if ($item["id"] -eq $photoId) {
          $targetPhoto = $item
          break
        }
      }
      if ($null -eq $targetPhoto -or $targetPhoto["status"] -ne "pending") { break }

      if ($decision -eq "discarded") {
        $targetPhoto["status"] = "discarded"
        $mutated = $true
      } elseif ($decision -eq "validated") {
        $targetPhoto["status"] = "validated"
        $sess["paparazzisScore"] = [Math]::Min(4, [int]$sess["paparazzisScore"] + 1)
        $lvl = [int]$sess["paparazzisScore"]
        $targetPhoto["escalationLevel"] = $lvl
        $targetPhoto["generatedHeadline"] = Get-GeneratedHeadline $targetPhoto["targetCelebrity"] $lvl
        $script:GameState["latestValidatedPhotoId"] = $targetPhoto["id"]

        $celebKey = [string]$targetPhoto["targetKey"]
        if ($script:GameState["celebrities"].ContainsKey($celebKey)) {
          $celeb = $script:GameState["celebrities"][$celebKey]
          if ([int]$celeb["lives"] -gt 0) {
            $celeb["lives"] = [int]$celeb["lives"] - 1
          }
        }
        Test-WinConditions
        $mutated = $true
      }
    }
    "TOGGLE_MISSION" {
      if ($sess["controlsLocked"]) { break }
      $celebKey = [string]$action["celebrityKey"]
      $missionId = [string]$action["missionId"]
      if (-not $script:GameState["celebrities"].ContainsKey($celebKey)) { break }
      foreach ($m in $script:GameState["celebrities"][$celebKey]["missions"]) {
        if ($m["id"] -eq $missionId) {
          if ($action.ContainsKey("completed") -and $null -ne $action["completed"]) {
            $m["completed"] = [bool]$action["completed"]
          } else {
            $m["completed"] = -not [bool]$m["completed"]
          }
          Update-FamososScore
          Test-WinConditions
          $mutated = $true
          break
        }
      }
    }
    "PENALIZE_PAPARAZZI" {
      if ($sess["controlsLocked"]) { break }
      $papaId = [string]$action["paparazziId"]
      if ($script:GameState["paparazzis"].ContainsKey($papaId)) {
        $script:GameState["paparazzis"][$papaId]["penaltyUntil"] = $now + 60000
        $mutated = $true
      }
    }
    "DECLARE_WINNER" {
      $winner = [string]$action["winner"]
      if ($winner -eq "paparazzis" -or $winner -eq "famosos") {
        $sess["winner"] = $winner
        $sess["winReason"] = if ($action.ContainsKey("reason") -and $action["reason"]) {
          [string]$action["reason"]
        } elseif ($winner -eq "paparazzis") {
          "Errealizazioaren erabakia: paparazzien garaipena."
        } else {
          "Errealizazioaren erabakia: ospetsuen garaipena."
        }
        $sess["currentAct"] = 3
        $sess["actLabel"] = $ACT_LABELS[3]
        $sess["timerRunning"] = $false
        $sess["lastTickAt"] = $null
        $sess["controlsLocked"] = $true
        $mutated = $true
      }
    }
    "NEW_MATCH" {
      $prevVersion = [int]$script:GameState["version"]
      $script:GameState = New-InitialState
      $script:GameState["version"] = $prevVersion + 1
      $mutated = $true
    }
  }

  if ($mutated) {
    $script:GameState["updatedAt"] = $now
    $script:GameState["version"] = [int]$script:GameState["version"] + 1
  }
  return $mutated
}

function Send-SseMessage($payloadText) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($payloadText)
  for ($i = $script:SseClients.Count - 1; $i -ge 0; $i--) {
    $entry = $script:SseClients[$i]
    try {
      $entry.Stream.Write($bytes, 0, $bytes.Length)
      $entry.Stream.Flush()
    } catch {
      try { $entry.Client.Close() } catch {}
      $script:SseClients.RemoveAt($i)
    }
  }
}

function ConvertTo-StateJson($obj) {
  return (ConvertTo-Json -InputObject $obj -Depth 12 -Compress)
}

function Broadcast-State {
  $json = ConvertTo-StateJson $script:GameState
  Send-SseMessage ("event: state`ndata: " + $json + "`n`n")
}

function Send-HttpResponse($stream, [int]$statusCode, [string]$statusText, [string]$contentType, [byte[]]$bodyBytes) {
  $header = "HTTP/1.1 $statusCode $statusText`r`n" +
            "Content-Type: $contentType`r`n" +
            "Content-Length: $($bodyBytes.Length)`r`n" +
            "Cache-Control: no-store`r`n" +
            "Access-Control-Allow-Origin: *`r`n" +
            "Connection: close`r`n`r`n"
  $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
  $stream.Write($headerBytes, 0, $headerBytes.Length)
  if ($bodyBytes.Length -gt 0) {
    $stream.Write($bodyBytes, 0, $bodyBytes.Length)
  }
  $stream.Flush()
}

function Get-MimeType($filePath) {
  switch ([System.IO.Path]::GetExtension($filePath).ToLowerInvariant()) {
    ".html" { return "text/html; charset=utf-8" }
    ".css"  { return "text/css; charset=utf-8" }
    ".js"   { return "application/javascript; charset=utf-8" }
    ".json"        { return "application/json; charset=utf-8" }
    ".webmanifest" { return "application/manifest+json; charset=utf-8" }
    ".svg"         { return "image/svg+xml" }
    ".png"  { return "image/png" }
    ".ico"  { return "image/x-icon" }
    default { return "application/octet-stream" }
  }
}

function Read-HttpRequest($stream) {
  $buffer = New-Object byte[] 65536
  $ms = New-Object System.IO.MemoryStream
  $headerEndIndex = -1
  $deadline = [DateTime]::UtcNow.AddSeconds(5)

  while ([DateTime]::UtcNow -lt $deadline) {
    if ($stream.DataAvailable) {
      $read = $stream.Read($buffer, 0, $buffer.Length)
      if ($read -le 0) { break }
      $ms.Write($buffer, 0, $read)

      $rawBytes = $ms.ToArray()
      $rawText = [System.Text.Encoding]::ASCII.GetString($rawBytes)
      $idx = $rawText.IndexOf("`r`n`r`n")
      if ($idx -ge 0) {
        $headerEndIndex = $idx + 4
        break
      }
    } else {
      Start-Sleep -Milliseconds 5
    }
  }

  if ($headerEndIndex -lt 0) { return $null }

  $allBytes = $ms.ToArray()
  $headerText = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEndIndex)
  $lines = $headerText -split "`r`n"
  $requestLine = $lines[0].Split(" ")
  if ($requestLine.Length -lt 2) { return $null }

  $method = $requestLine[0].ToUpperInvariant()
  $rawPath = $requestLine[1]
  $path = $rawPath.Split("?")[0]

  $contentLength = 0
  foreach ($line in $lines) {
    if ($line -match "^Content-Length:\s*(\d+)") {
      $contentLength = [int]$Matches[1]
    }
  }

  if ($contentLength -gt 0) {
    $alreadyBody = $allBytes.Length - $headerEndIndex
    $bodyStream = New-Object System.IO.MemoryStream
    if ($alreadyBody -gt 0) {
      $bodyStream.Write($allBytes, $headerEndIndex, $alreadyBody)
    }
    $bodyDeadline = [DateTime]::UtcNow.AddSeconds(10)
    while ($bodyStream.Length -lt $contentLength -and [DateTime]::UtcNow -lt $bodyDeadline) {
      if ($stream.DataAvailable) {
        $need = [Math]::Min($buffer.Length, $contentLength - [int]$bodyStream.Length)
        $read = $stream.Read($buffer, 0, $need)
        if ($read -le 0) { break }
        $bodyStream.Write($buffer, 0, $read)
      } else {
        Start-Sleep -Milliseconds 5
      }
    }
    $bodyText = [System.Text.Encoding]::UTF8.GetString($bodyStream.ToArray())
  } else {
    $bodyText = ""
  }

  return @{
    Method = $method
    Path = $path
    RawPath = $rawPath
    Body = $bodyText
  }
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
$listener.Start()

$localIps = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
  Where-Object { $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork } |
  ForEach-Object { $_.IPAddressToString }

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " FLASH & FAMA: Denbora errealeko zerbitzari lokala (HTTP + SSE)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Lokala:    http://localhost:$Port"
foreach ($ip in $localIps) {
  Write-Host " WiFi sarea: http://${ip}:$Port"
}
Write-Host " Sakatu Ctrl+C zerbitzaria gelditzeko."
Write-Host ""

$lastPingMs = Get-NowMs

try {
  while ($true) {
    $now = Get-NowMs

    if (Invoke-StateTick $now) {
      Broadcast-State
    }

    if (($now - $lastPingMs) -ge 15000) {
      Send-SseMessage ": ping`n`n"
      $lastPingMs = $now
    }

    if ($listener.Pending()) {
      $client = $listener.AcceptTcpClient()
      $client.NoDelay = $true
      $stream = $client.GetStream()
      $req = Read-HttpRequest $stream

      if ($null -eq $req) {
        try { $client.Close() } catch {}
        continue
      }

      $keepOpen = $false

      try {
        if ($req.Method -eq "OPTIONS") {
          $empty = [byte[]]@()
          $corsHeader = "HTTP/1.1 204 No Content`r`nAccess-Control-Allow-Origin: *`r`nAccess-Control-Allow-Methods: GET, POST, OPTIONS`r`nAccess-Control-Allow-Headers: Content-Type`r`nConnection: close`r`n`r`n"
          $hb = [System.Text.Encoding]::ASCII.GetBytes($corsHeader)
          $stream.Write($hb, 0, $hb.Length)
          $stream.Flush()
        }
        elseif ($req.Method -eq "GET" -and $req.Path -eq "/api/events") {
          $sseHeader = "HTTP/1.1 200 OK`r`nContent-Type: text/event-stream; charset=utf-8`r`nCache-Control: no-cache`r`nConnection: keep-alive`r`nAccess-Control-Allow-Origin: *`r`n`r`n"
          $hb = [System.Text.Encoding]::ASCII.GetBytes($sseHeader)
          $stream.Write($hb, 0, $hb.Length)
          $initJson = ConvertTo-StateJson $script:GameState
          $initPayload = [System.Text.Encoding]::UTF8.GetBytes("event: state`ndata: " + $initJson + "`n`n")
          $stream.Write($initPayload, 0, $initPayload.Length)
          $stream.Flush()
          [void]$script:SseClients.Add([pscustomobject]@{ Client = $client; Stream = $stream })
          $keepOpen = $true
        }
        elseif ($req.Method -eq "GET" -and $req.Path -eq "/api/state") {
          [void](Invoke-StateTick (Get-NowMs))
          $json = ConvertTo-StateJson $script:GameState
          Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" ([System.Text.Encoding]::UTF8.GetBytes($json))
        }
        elseif ($req.Method -eq "GET" -and $req.Path -eq "/api/rtc") {
          $nowMs = Get-NowMs
          if ($req.RawPath -match "channelId=([^&]+)") {
            $cid = [System.Uri]::UnescapeDataString($Matches[1])
            $chObj = if ($script:RtcChannels.ContainsKey($cid)) { $script:RtcChannels[$cid] } else { New-RtcChannel $cid }
            $json = ConvertTo-StateJson @{ channel = $chObj; serverNow = $nowMs }
            Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" ([System.Text.Encoding]::UTF8.GetBytes($json))
          } else {
            $json = ConvertTo-StateJson @{ channels = $script:RtcChannels; serverNow = $nowMs }
            Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" ([System.Text.Encoding]::UTF8.GetBytes($json))
          }
        }
        elseif ($req.Method -eq "POST" -and $req.Path -eq "/api/rtc") {
          $parsed = $Serializer.DeserializeObject($req.Body)
          $nowMs = Get-NowMs
          $changed = Invoke-RtcAction $parsed $nowMs
          $cid = if ($parsed.ContainsKey("channelId")) { [string]$parsed["channelId"] } else { "" }
          $chObj = if ($script:RtcChannels.ContainsKey($cid)) { $script:RtcChannels[$cid] } else { $null }
          $json = ConvertTo-StateJson @{ ok = $true; changed = $changed; channel = $chObj; serverNow = $nowMs }
          Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" ([System.Text.Encoding]::UTF8.GetBytes($json))
        }
        elseif ($req.Method -eq "POST" -and $req.Path -eq "/api/action") {
          $parsed = $Serializer.DeserializeObject($req.Body)
          $mutated = Invoke-GameAction $parsed
          if ($mutated) { Broadcast-State }
          $respObj = @{ ok = $true; mutated = $mutated; state = $script:GameState }
          $respJson = ConvertTo-StateJson $respObj
          Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" ([System.Text.Encoding]::UTF8.GetBytes($respJson))
        }
        elseif ($req.Method -eq "GET") {
          $relPath = if ($req.Path -eq "/") { "index.html" } else { $req.Path.TrimStart("/") }
          $safeRel = $relPath -replace "\.\.", ""
          $fullPath = [System.IO.Path]::GetFullPath((Join-Path $RootDir $safeRel))

          if ($fullPath.StartsWith($RootDir, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path $fullPath -PathType Leaf)) {
            $fileBytes = [System.IO.File]::ReadAllBytes($fullPath)
            Send-HttpResponse $stream 200 "OK" (Get-MimeType $fullPath) $fileBytes
          } else {
            $notFound = [System.Text.Encoding]::UTF8.GetBytes("404 - Ez da aurkitu")
            Send-HttpResponse $stream 404 "Not Found" "text/plain; charset=utf-8" $notFound
          }
        }
        else {
          $badReq = [System.Text.Encoding]::UTF8.GetBytes("405 - Metodoa ez dago baimenduta")
          Send-HttpResponse $stream 405 "Method Not Allowed" "text/plain; charset=utf-8" $badReq
        }
      } catch {
        $errMsg = "$($_.Exception.Message) (linea $($_.InvocationInfo.ScriptLineNumber))"
        Write-Warning $errMsg
        try {
          $errObj = @{ ok = $false; error = $errMsg }
          $errBytes = [System.Text.Encoding]::UTF8.GetBytes((ConvertTo-StateJson $errObj))
          Send-HttpResponse $stream 500 "Internal Server Error" "application/json; charset=utf-8" $errBytes
        } catch {}
      } finally {
        if (-not $keepOpen) {
          try { $client.Close() } catch {}
        }
      }
    } else {
      Start-Sleep -Milliseconds 15
    }
  }
} finally {
  $listener.Stop()
  foreach ($entry in $script:SseClients) {
    try { $entry.Client.Close() } catch {}
  }
}
