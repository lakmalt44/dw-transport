const fs = require('fs');
const path = require('path');

const migrationsDir = path.resolve(__dirname, '../../../supabase/migrations');
const files = fs.readdirSync(migrationsDir).sort();

const tableCols = {};

for (const file of files) {
  const num = parseInt(file.split('_')[0].slice(-2));
  if (num > 16) continue;
  const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\n\);/gi;
  let match;
  while ((match = tableRegex.exec(content)) !== null) {
    const tableName = match[1].toLowerCase();
    const body = match[2];
    if (!tableCols[tableName]) tableCols[tableName] = new Set();
    const lines = body.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('--') || trimmed.startsWith('CONSTRAINT') || trimmed.startsWith('PRIMARY') || trimmed.startsWith('UNIQUE') || trimmed.startsWith('CHECK') || trimmed.startsWith('FOREIGN')) continue;
      const colMatch = trimmed.match(/^([a-z0-9_]+)\s+/i);
      if (colMatch) {
        tableCols[tableName].add(colMatch[1].toLowerCase());
      }
    }
  }
}

// Add columns from 017-022
for (const file of files) {
  const num = parseInt(file.split('_')[0].slice(-2));
  if (num <= 16) continue;
  const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\n\);/gi;
  let match;
  while ((match = tableRegex.exec(content)) !== null) {
    const tableName = match[1].toLowerCase();
    const body = match[2];
    if (!tableCols[tableName]) tableCols[tableName] = new Set();
    const lines = body.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('--') || trimmed.startsWith('CONSTRAINT') || trimmed.startsWith('PRIMARY') || trimmed.startsWith('UNIQUE') || trimmed.startsWith('CHECK') || trimmed.startsWith('FOREIGN')) continue;
      const colMatch = trimmed.match(/^([a-z0-9_]+)\s+/i);
      if (colMatch) {
        tableCols[tableName].add(colMatch[1].toLowerCase());
      }
    }
  }
  const alterRegex = /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:public\.)?([a-z0-9_]+)\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z0-9_]+)/gi;
  while ((match = alterRegex.exec(content)) !== null) {
    const tableName = match[1].toLowerCase();
    const colName = match[2].toLowerCase();
    if (tableCols[tableName]) tableCols[tableName].add(colName);
  }
}

console.log('Known tables:', Object.keys(tableCols).length);

// Scan migrations 019, 020, 021, 022 for policies referencing columns
let errors = 0;
for (const file of files) {
  const num = parseInt(file.split('_')[0].slice(-2));
  if (num < 19) continue;
  const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  // Match CREATE POLICY ... ON public.<table_name>
  const policyBlocks = content.split(/CREATE\s+POLICY/gi);
  for (let i = 1; i < policyBlocks.length; i++) {
    const block = policyBlocks[i];
    const onMatch = block.match(/ON\s+(?:public\.)?([a-z0-9_]+)/i);
    if (!onMatch) continue;
    const targetTable = onMatch[1].toLowerCase();
    if (!tableCols[targetTable]) {
      console.log(`[${file}] Policy on unknown table: ${targetTable}`);
      errors++;
    }
  }
}

console.log('Policy validation errors:', errors);
