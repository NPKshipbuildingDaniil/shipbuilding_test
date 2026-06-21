const fs = require('fs');
const readline = require('readline');

const path = 'C:\\Users\\fin63\\.gemini\\antigravity\\brain\\0575f058-c63f-4543-a72c-e68970c5457b\\.system_generated\\logs\\transcript_full.jsonl';

const fileStream = fs.createReadStream(path, 'utf8');
const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

let lastUserMsg = '';

rl.on('line', (line) => {
  try {
    const data = JSON.parse(line);
    if (data.type === 'USER_INPUT') {
      lastUserMsg = data.content;
    }
  } catch(e) {}
});

rl.on('close', () => {
  fs.writeFileSync('questions.txt', lastUserMsg, 'utf8');
  console.log('Success');
});
