import json
import os

transcript_path = r'C:\Users\fin63\.gemini\antigravity\brain\0575f058-c63f-4543-a72c-e68970c5457b\.system_generated\logs\transcript_full.jsonl'

user_msgs = []
with open(transcript_path, 'r', encoding='utf-8') as f:
    for line in f:
        try:
            data = json.loads(line)
            if data.get('type') == 'USER_INPUT':
                user_msgs.append(data.get('content', ''))
        except:
            pass

if user_msgs:
    last_msg = user_msgs[-1]
    # To avoid huge file if it's too big, just get the last 20000 chars which has the questions
    with open('questions.txt', 'w', encoding='utf-8') as out:
        out.write(last_msg)
    print("Success")
else:
    print("No user messages found")
