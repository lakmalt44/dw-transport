const fs = require('fs');
const path = require('path');

const migrationsDir = path.resolve(__dirname, '../../../supabase/migrations');
const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

let totalErrors = 0;

files.forEach(file => {
  const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  const lines = content.split(/\r?\n/);

  // Check multiple INTO in single line
  lines.forEach((l, idx) => {
    if (l.trim().startsWith('--')) return;
    const intoMatches = l.match(/\bINTO\b/gi);
    if (intoMatches && intoMatches.length > 1) {
      console.log(`[SYNTAX_ERR] ${file}:${idx + 1} - Duplicate INTO: ${l.trim()}`);
      totalErrors++;
    }
  });

  // Check function block IF / END IF balance
  const funcRegex = /CREATE(?:\s+OR\s+REPLACE)?\s+FUNCTION\s+([a-zA-Z0-9_.]+)\s*\([\s\S]*?\)\s*RETURNS[\s\S]*?AS\s*\$\$([\s\S]*?)\$\$\s*LANGUAGE/gi;
  let match;
  while ((match = funcRegex.exec(content)) !== null) {
    const fnName = match[1];
    const body = match[2];
    const cleanBody = body.split(/\r?\n/)
      .map(line => line.replace(/--.*$/, '').trim())
      .join('\n');
    
    // In PL/pgSQL, each conditional block begins with IF and ends with END IF.
    const ifMatches = cleanBody.match(/(?<!\bEND\s+)\bIF\b/gi) || [];
    const endIfMatches = cleanBody.match(/\bEND\s+IF\b/gi) || [];
    
    if (ifMatches.length !== endIfMatches.length) {
      console.log(`[SYNTAX_ERR] ${file} Function ${fnName} IF/END IF mismatch: IF statements=${ifMatches.length}, END IF=${endIfMatches.length}`);
      totalErrors++;
    }
  }

  // Check CREATE TRIGGER syntax
  const trigRegex = /CREATE\s+TRIGGER\s+([a-zA-Z0-9_]+)[\s\S]*?;/gi;
  while ((match = trigRegex.exec(content)) !== null) {
    const trigName = match[1];
    const stmt = match[0];
    const forEachCount = (stmt.match(/FOR\s+EACH\s+ROW/gi) || []).length;
    if (forEachCount > 1) {
      console.log(`[SYNTAX_ERR] ${file} Trigger ${trigName} duplicate FOR EACH ROW: count=${forEachCount}`);
      totalErrors++;
    }
  }
});

console.log(`Syntax audit complete across all ${files.length} migrations. Genuine errors: ${totalErrors}`);
