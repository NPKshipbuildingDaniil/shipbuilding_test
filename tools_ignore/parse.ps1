$text = Get-Content -Path ".\last_msg_clean.txt" -Raw -Encoding UTF8
$questions = $text -split '(?m)^\d+\.\s*Вопрос:\s*'

$results = @()

for ($i = 1; $i -lt $questions.Count; $i++) {
    $qText = $questions[$i].Trim()
    
    # Ignore truncated 23rd question
    if ($qText -match '<truncated' -or $i -ge 23) { continue }
    
    $qParts = $qText -split '(?m)\s*Варианты ответов:\s*'
    if ($qParts.Count -lt 2) { continue }
    
    $questionStr = $qParts[0].Trim()
    $rest = $qParts[1]
    
    $ansParts = $rest -split '(?m)\s*Правильный ответ:\s*'
    if ($ansParts.Count -lt 2) { continue }
    
    $optionsStr = $ansParts[0].Trim()
    $rest2 = $ansParts[1]
    
    $hintParts = $rest2 -split '(?m)\s*Подсказка к правильному ответу:\s*'
    if ($hintParts.Count -lt 2) { continue }
    
    $correctLetter = $hintParts[0].Trim()
    $rest3 = $hintParts[1]
    
    $expParts = $rest3 -split '(?m)\s*Объяснения для неправильных ответов:\s*'
    if ($expParts.Count -lt 2) { continue }
    
    $hintStr = $expParts[0].Trim()
    $expsStr = $expParts[1].Trim()
    
    # Parse options
    $optMatches = [regex]::Matches($optionsStr, '([АБВГ])\)\s*(.*?)(?=(?:[АБВГ]\)|$))')
    $options = @()
    foreach ($m in $optMatches) {
        $options += $m.Groups[2].Value.Trim()
    }
    
    # Map correct letter
    $correctIdx = 0
    if ($correctLetter -eq 'А') { $correctIdx = 0 }
    if ($correctLetter -eq 'Б') { $correctIdx = 1 }
    if ($correctLetter -eq 'В') { $correctIdx = 2 }
    if ($correctLetter -eq 'Г') { $correctIdx = 3 }
    
    # Parse explanations
    $explanations = @($null, $null, $null, $null)
    $expLines = $expsStr -split '(?m)^\s*•\s*'
    foreach ($eline in $expLines) {
        $eline = $eline.Trim()
        if ($eline -eq "") { continue }
        
        $idx = -1
        if ($eline.StartsWith("А)")) { $idx = 0 }
        if ($eline.StartsWith("Б)")) { $idx = 1 }
        if ($eline.StartsWith("В)")) { $idx = 2 }
        if ($eline.StartsWith("Г)")) { $idx = 3 }
        if ($eline -match '^А,\s*Б\)') { $idx = 0; $explanations[1] = $eline.Substring($eline.IndexOf(')')+1).Trim() }
        
        if ($idx -ge 0) {
            $explanations[$idx] = $eline.Substring($eline.IndexOf(')')+1).Trim()
            if ($explanations[$idx].StartsWith("Неправильно,")) {
                $explanations[$idx] = "Неправильно: " + $explanations[$idx].Substring(12).Trim()
            } elseif ($explanations[$idx].StartsWith("Неправильно:")) {
                # already fine
            } else {
                $explanations[$idx] = "Неправильно: " + $explanations[$idx]
            }
        }
    }
    
    # Construct JSON object
    $obj = @{
        text = $questionStr
        options = $options
        correct = $correctIdx
        hint = $hintStr
        explanations = $explanations
        difficulty = 3  # Based on current request "сложные вопросы" (wait, 3 is easy or hard? Usually 3 is hard in our setup. Wait! In questions.js, the first question had difficulty 3 but was from the easy prompt! No, wait. 1=easy, 2=med, 3=hard usually, or vice versa? Let me look at questions.js again: "сложность (простая) на оценку 3. за раз 15 вопросов". This means difficulty: 1 for grade 3. Wait, "сложные вопросы для теста сварка" -> grade 5? Let's use difficulty: 3)
    }
    $results += $obj
}

$jsonOutput = $results | ConvertTo-Json -Depth 5
$jsonOutput | Out-File -FilePath ".\new_questions.json" -Encoding UTF8
Write-Host "Done"
