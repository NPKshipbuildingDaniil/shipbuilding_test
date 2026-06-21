import json
import re

with open("new_questions_medium.txt", "r", encoding="utf-8") as f:
    text = f.read()

# Split by numbering like "1. Вопрос:", "2. Вопрос:"
blocks = re.split(r'\n?\d+\.\s*Вопрос:\s*', text)
blocks = [b.strip() for b in blocks if b.strip()]

questions = []
for b in blocks:
    q_match = re.search(r'^(.*?)\s*Варианты ответов:', b, re.DOTALL)
    if not q_match: continue
    q_text = q_match.group(1).strip()
    
    # Options
    opt_match = re.search(r'Варианты ответов:\s*А\)(.*?)\s*Б\)(.*?)\s*В\)(.*?)\s*Г\)(.*?)\s*Правильный ответ:', b, re.DOTALL)
    if not opt_match: continue
    options = [
        opt_match.group(1).strip(),
        opt_match.group(2).strip(),
        opt_match.group(3).strip(),
        opt_match.group(4).strip()
    ]
    
    # Correct answer
    ans_match = re.search(r'Правильный ответ:\s*([АБВГ])', b)
    if not ans_match: continue
    ans_letter = ans_match.group(1)
    correct_idx = {'А': 0, 'Б': 1, 'В': 2, 'Г': 3}[ans_letter]
    
    # Hint
    hint_match = re.search(r'Подсказка к правильному ответу:\s*(.*?)\s*Объяснения для неправильных ответов:', b, re.DOTALL)
    hint = hint_match.group(1).strip() if hint_match else ""
    
    # Explanations
    exp_block_match = re.search(r'Объяснения для неправильных ответов:\s*(.*)', b, re.DOTALL)
    exps = ["", "", "", ""]
    if exp_block_match:
        exp_text = exp_block_match.group(1).strip()
        lines = exp_text.split('\n')
        for line in lines:
            if 'А)' in line: exps[0] = line.split('А)')[1].strip()
            elif 'Б)' in line: exps[1] = line.split('Б)')[1].strip()
            elif 'В)' in line: exps[2] = line.split('В)')[1].strip()
            elif 'Г)' in line: exps[3] = line.split('Г)')[1].strip()
            
            # Clean up bullet points
            for i in range(4):
                if exps[i].startswith('•\t'): exps[i] = exps[i][2:].strip()
                if exps[i].startswith('•'): exps[i] = exps[i][1:].strip()
                if exps[i].startswith('Неправильно. '): exps[i] = exps[i][13:].strip()
                elif exps[i].startswith('Неправильно, '): exps[i] = exps[i][13:].strip()
                elif exps[i].startswith('Неправильно:'): exps[i] = exps[i][12:].strip()

    questions.append({
        "difficulty": 2,
        "text": q_text,
        "options": options,
        "correct": correct_idx,
        "hint": hint,
        "explanations": exps
    })

# Now read existing questions.js
with open("questions.js", "r", encoding="utf-8") as f:
    js_content = f.read()

# remove trailing "];"
js_content = js_content.strip()
if js_content.endswith('];'):
    js_content = js_content[:-2]
else:
    print("Could not find ending ];")
    exit(1)

# format new questions
new_str = ""
for q in questions:
    new_str += ",\n  " + json.dumps(q, ensure_ascii=False, indent=4).replace('\n', '\n  ')

js_content += new_str + "\n];\n"

with open("questions.js", "w", encoding="utf-8") as f:
    f.write(js_content)

print(f"Added {len(questions)} questions!")
