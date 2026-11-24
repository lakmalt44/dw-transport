const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const mDir = path.resolve(__dirname, '../../../supabase/migrations');
const files = fs.readdirSync(mDir).sort();

console.log('| Migration File | SHA-256 Checksum |');
console.log('| :--- | :--- |');

for (const f of files) {
  if (!f.endsWith('.sql')) continue;
  const content = fs.readFileSync(path.join(mDir, f));
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  console.log(`| \`${f}\` | \`${hash}\` |`);
}
